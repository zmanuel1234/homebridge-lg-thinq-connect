// The platform against the fake LG server: finding appliances, registering and reusing
// accessories, removing old ones only after a successful listing, failures, and commands.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import type { API, Logging, PlatformAccessory, PlatformConfig } from 'homebridge';
import type * as HapNodejs from '@homebridge/hap-nodejs';
import { LGThinQPlatform, readSettings, untilNextEnergyCheck } from '../src/platform.js';
import { ThinQClient } from '../src/api.js';
import { totalConsumption } from '../src/energy.js';
import { FakeLG } from './fake-lg.js';
import { FakeBroker } from './fake-broker.js';
import { connect } from 'node:net';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

type Hap = typeof HapNodejs;
let hap: Hap | null = null;
let loadError = '';
try {
  hap = require('@homebridge/hap-nodejs') as Hap;
} catch (err) {
  loadError = (err as Error).message.split('\n')[0];
}

test('settings: defaults, limits and clean-up', () => {
  const s = readSettings({ platform: 'LGThinQConnect' } as PlatformConfig);
  assert.deepEqual(s, { token: '', country: 'US', pollInterval: 60, runningPollInterval: 30, allowControl: false, liveUpdates: true, phaseSensors: [], tubCleanAfter: 0, lintFilterAfter: 0, lintFilterAutoClear: false, ventCheckPercent: 0, doneHoldMinutes: 120, powerSwitch: false, experimental: false, extraControls: true, sensorsAsOccupancy: false, ignore: [], appliances: new Map(), energy: true });
  const t = readSettings({
    platform: 'LGThinQConnect', token: ' abc ', country: 'gb', pollInterval: 5, runningPollInterval: '9999',
    allowControl: 'yes', liveUpdates: false, phaseSensors: ['SPINNING', '', 3], tubCleanAfter: 500, lintFilterAfter: 500, lintFilterAutoClear: 'yes', ventCheckPercent: -5, doneHoldMinutes: 99999, experimental: 'yes', extraControls: false, sensorType: 'occupancy', problemSensor: 'contact', ignore: [' Dryer '], energy: false,
    appliances: [{ name: ' Living Room AC ', acModes: 'cool', acSwing: 'both', temperatureSensor: true, extraControls: false, hideRemoteStart: true, odd: 1 },
      { name: '', acModes: 'cool' }, { name: 'Purifier', acModes: 'sideways', acSwing: 7 }, 'junk'],
  } as unknown as PlatformConfig);
  assert.deepEqual(t, { token: 'abc', country: 'GB', pollInterval: 30, runningPollInterval: 600, allowControl: false, liveUpdates: false, phaseSensors: ['SPINNING'], tubCleanAfter: 200, lintFilterAfter: 100, lintFilterAutoClear: false, ventCheckPercent: 0, doneHoldMinutes: 1440, powerSwitch: false, experimental: false, extraControls: false, sensorsAsOccupancy: true, ignore: ['dryer'], energy: false,
    appliances: new Map([['living room ac', { acModes: 'cool', acSwing: 'both', temperatureSensor: true, extraControls: false, hideRemoteStart: true }], ['purifier', {}]]) });
});

test('settings: "Sensors show as" is contact by default; an earlier "Problem sensors show as: Occupancy" carries over', () => {
  const read = (c: Record<string, unknown>) => readSettings({ platform: 'LGThinQConnect', ...c } as PlatformConfig).sensorsAsOccupancy;
  assert.equal(read({}), false);
  assert.equal(read({ problemSensor: 'contact', notificationSensors: 'occupancy' }), false, 'the old defaults, as the settings screen saved them');
  assert.equal(read({ problemSensor: 'occupancy' }), true, 'occupancy chosen before');
  assert.equal(read({ problemSensor: 'occupancy', sensorType: 'contact' }), false, 'the new setting wins');
  assert.equal(read({ sensorType: 'occupancy' }), true);
});

if (!hap) {
  test('platform tests', { skip: `HAP library doesn't load on Node ${process.version}: ${loadError}` }, () => {});
} else {
  defineTests(hap);
}

function defineTests(hap: Hap): void {
  const { Service: S, Characteristic: C } = hap;

  async function homebridge(t: { after(fn: () => unknown): void }, config: Record<string, unknown> = {}) {
    const lg = await new FakeLG().start();
    const api = new EventEmitter() as EventEmitter & Record<string, unknown>;
    const calls = { registered: [] as PlatformAccessory[], updated: [] as PlatformAccessory[], unregistered: [] as PlatformAccessory[] };
    api.hap = hap;
    api.platformAccessory = function (name: string, uuid: string): PlatformAccessory {
      return Object.assign(new hap!.Accessory(name, uuid), { context: {} }) as unknown as PlatformAccessory;
    };
    api.registerPlatformAccessories = (_p: string, _n: string, list: PlatformAccessory[]) => calls.registered.push(...list);
    api.updatePlatformAccessories = (list: PlatformAccessory[]) => calls.updated.push(...list);
    api.unregisterPlatformAccessories = (_p: string, _n: string, list: PlatformAccessory[]) => calls.unregistered.push(...list);
    const lines: string[] = [];
    const log = Object.fromEntries(['info', 'warn', 'error', 'debug']
      .map((l) => [l, (m: string) => lines.push(`${l}: ${m}`)])) as unknown as Logging;
    const platforms: LGThinQPlatform[] = [];
    t.after(async () => { platforms.forEach((p) => p.stop()); await lg.stop(); });

    /** Start a platform with these cached accessories; resolves once its first discovery is done. */
    const start = async (cached: PlatformAccessory[] = [], over: Record<string, unknown> = {}, broker?: FakeBroker) => {
      const cfg = { platform: 'LGThinQConnect', token: lg.token, liveUpdates: !!broker, ...config, ...over } as PlatformConfig;
      const client = new ThinQClient({ token: String(cfg.token || 'x'), country: 'US', baseUrl: lg.url });
      const platform = new LGThinQPlatform(log, cfg, api as unknown as API, client);
      if (broker) {
        platform.liveOverrides = {
          connect: () => connect(broker.port, '127.0.0.1'),
          newIdentity: () => ({ privateKeyPem: 'KEY', csrPem: '-----BEGIN CERTIFICATE REQUEST-----\nx\n-----END CERTIFICATE REQUEST-----\n' }),
          storageFile: join(mkdtempSync(join(tmpdir(), 'lg-platform-')), 'live.json'),
        };
      }
      platforms.push(platform);
      cached.forEach((a) => platform.configureAccessory(a));
      await platform.start();
      return platform;
    };
    return { lg, api, calls, lines, start };
  }

  test('no token: a warning with where to get one, nothing added', async (t) => {
    const hb = await homebridge(t);
    await hb.start([], { token: '' });
    assert.equal(hb.calls.registered.length, 0);
    assert.ok(hb.lines.includes('warn: No LG personal access token set. Create one at https://connect-pat.lgthinq.com '
      + 'and paste it in this plugin\'s settings.'));
  });

  test('our washer and dryer are added, named as in the ThinQ app, and checked right away', async (t) => {
    const hb = await homebridge(t);
    const platform = await hb.start();
    assert.deepEqual(hb.calls.registered.map((a) => a.displayName), ['Front Load Washer', 'Dryer']);
    assert.ok(hb.lines.includes('info: Added "Front Load Washer" (F3P2CYVAT__).'));
    assert.equal(hb.lines.filter((l) => l === 'info: Signed in to LG (US): found Front Load Washer, Dryer.').length, 1);
    assert.deepEqual(platform.machines.map((m) => m.units[0].status?.state), ['POWER_OFF', 'POWER_OFF']);
    assert.ok(hb.lg.requests.some((r) => r.path === 'devices/device-1/state'));
    assert.ok(!hb.lines.some((l) => l.includes('experimental')), 'washer and dryer are tested types');
    // The serial shown in the Home app is not LG's device ID
    const serial = hb.calls.registered[0].getService(S.AccessoryInformation)!.getCharacteristic(C.SerialNumber).value;
    assert.match(serial as string, /^[0-9A-F]{12}$/);
  });

  test('restarting reuses the cached accessories instead of adding new ones', async (t) => {
    const hb = await homebridge(t);
    await hb.start();
    const cached = hb.calls.registered.splice(0);
    await hb.start(cached);
    assert.equal(hb.calls.registered.length, 0);
    assert.equal(hb.calls.updated.length, 2);
    assert.equal(hb.calls.unregistered.length, 0);
  });

  test('3.0 settings: each appliance\'s own settings, the general ones for the rest', async (t) => {
    const hb = await homebridge(t, {
      general: { sensorType: 'contact' }, washer: { tubCleanAfter: 30 }, dryer: { lintFilterAfter: 1, ventCheckPercent: 30 },
      laundry: { phaseSensors: ['SPINNING'] },
      appliances: [{ name: 'Dryer', type: 'dryer', sensorType: 'occupancy', lintFilterAfter: 0, phaseSensors: ['COOLING'] }],
    });
    await hb.start();
    const [washer, dryer] = ['device-1', 'device-2'].map((id) => hb.calls.registered.find((a) => a.context.deviceId === id)!);
    const S = hap!.Service;
    const has = (a: typeof washer, type: typeof S.ContactSensor, sub: string) => !!a.services.find((s) => s.UUID === type.UUID && s.subtype === sub);
    // The washer: the general settings
    assert.ok(has(washer, S.ContactSensor, 'done'), 'contact sensors');
    assert.ok(has(washer, S.ContactSensor, 'tub-clean'), 'tub clean after 30');
    assert.ok(has(washer, S.OccupancySensor, 'phase-SPINNING'));
    // The dryer: its own
    assert.ok(has(dryer, S.OccupancySensor, 'done'), 'occupancy sensors, its own choice');
    assert.ok(!has(dryer, S.OccupancySensor, 'lint-filter') && !has(dryer, S.ContactSensor, 'lint-filter'), 'lint reminder off for it');
    assert.ok(has(dryer, S.OccupancySensor, 'vent-check'), 'vent check: the general 30 %');
    assert.ok(has(dryer, S.OccupancySensor, 'phase-COOLING') && !has(dryer, S.OccupancySensor, 'phase-SPINNING'), 'its own phases');
  });

  test('an appliance renamed in the ThinQ app: its tiles and sensors follow, except names changed in the Home app', async (t) => {
    const hb = await homebridge(t);
    await hb.start();
    const cached = hb.calls.registered.splice(0);
    const washer = cached.find((a) => a.context.deviceId === 'device-1')!;
    const named = (sub: string) => washer.services.find((s) => s.subtype === sub)!.getCharacteristic(hap!.Characteristic.ConfiguredName);
    const old = named('done').value as string;
    assert.match(old, / Finished$/);
    named('problem').updateValue('Laundry trouble');
    const alias = hb.lg.devices.find((d) => d.deviceId === 'device-1')!.deviceInfo.alias;
    hb.lg.devices.find((d) => d.deviceId === 'device-1')!.deviceInfo.alias = 'Washer';
    await hb.start(cached);
    assert.equal(named('done').value, 'Washer Finished');
    assert.equal(named('cycle').value, 'Washer');
    assert.equal(named('problem').value, 'Laundry trouble', 'a name chosen in the Home app stays');
    assert.ok(hb.lines.includes(`info: "${alias}" is now "Washer" (renamed in the ThinQ app): its tiles and sensors take the new name, `
      + 'except ones renamed in the Home app.'));
  });

  test('a ThinQ rename is followed for accessories cached before 2.0.1, from the name they were added with', async (t) => {
    const hb = await homebridge(t);
    await hb.start();
    const cached = hb.calls.registered.splice(0);
    const washer = cached.find((a) => a.context.deviceId === 'device-1')!;
    delete (washer.context as { applianceName?: string }).applianceName;
    hb.lg.devices.find((d) => d.deviceId === 'device-1')!.deviceInfo.alias = 'Washer';
    await hb.start(cached);
    const done = washer.services.find((s) => s.subtype === 'done')!;
    assert.equal(done.getCharacteristic(hap!.Characteristic.ConfiguredName).value, 'Washer Finished');
  });

  test('an ignored appliance is removed from the Home app right away', async (t) => {
    const hb = await homebridge(t);
    await hb.start();
    const cached = hb.calls.registered.splice(0);
    await hb.start(cached, { ignore: ['dryer'] });
    assert.deepEqual(hb.calls.unregistered.map((a) => a.displayName), ['Dryer']);
    assert.ok(hb.lines.includes('info: Leaving out "Dryer" (in the ignore list).'));
  });

  test('LG unreachable at startup: cached accessories stay, and it tries again later', async (t) => {
    const hb = await homebridge(t);
    await hb.start();
    const cached = hb.calls.registered.splice(0);
    hb.lg.failWith = [503, '', 'Service unavailable'];
    await hb.start(cached);
    assert.equal(hb.calls.unregistered.length, 0);
    assert.ok(hb.lines.some((l) => l.startsWith('error: Couldn\'t list your LG appliances: HTTP 503') && l.includes('Trying again in 1 min')));
  });

  test('LG unreachable at startup: a tap on a kept accessory gets "No Response" and a log line, not silence', async (t) => {
    const hb = await homebridge(t);
    await hb.start();
    const cached = hb.calls.registered.splice(0);
    hb.lg.devices[0].state = [{ runState: { currentState: 'RUNNING' }, timer: { remainHour: 0, remainMinute: 30 },
      remoteControlEnable: { remoteControlEnabled: true }, location: { locationName: 'MAIN' } }];
    hb.lg.failWith = [503, '', 'Service unavailable'];
    const platform = await hb.start(cached, { allowControl: true });
    const valve = cached[0].getService(S.Valve)!;
    await assert.rejects(valve.getCharacteristic(C.Active).handleSetRequest(1));
    assert.ok(hb.lines.some((l) => l.startsWith('warn: [Front Load Washer] Not set up yet')));
    assert.equal(hb.lg.requests.filter((r) => r.method === 'POST').length, 0, 'nothing sent to LG');
    // LG back: set up on the same accessories, with nothing of the "No Response" handlers left
    hb.lg.failWith = null;
    await platform.discover();
    assert.equal(hb.calls.registered.length, 0, 'no new accessories');
    const identify = cached[0].getService(S.AccessoryInformation)!.getCharacteristic(C.Identify);
    await identify.handleSetRequest(true);
    await valve.getCharacteristic(C.SetDuration).handleSetRequest(600);
    await valve.getCharacteristic(C.Active).handleSetRequest(0);
    assert.equal(hb.lg.requests.filter((r) => r.method === 'POST').length, 1, 'the tap (pause) reaches LG now');
    assert.equal(hb.lines.filter((l) => l.includes('Not set up yet')).length, 1, 'no refusals after setup');
  });

  const until = async (check: () => boolean): Promise<void> => {
    const end = Date.now() + 3000;
    while (!check()) {
      if (Date.now() > end) { throw new Error('timed out waiting'); }
      await new Promise((r) => setTimeout(r, 10));
    }
  };

  const TOTAL = 'E863F10C-079E-48FF-8F27-9C2605A29F52';
  const EVE_CONSUMPTION = 'E863F008-079E-48FF-8F27-9C2605A29F52';
  const energyOf = (acc: PlatformAccessory) => acc.services.find((x) => x.UUID === EVE_CONSUMPTION && x.subtype === 'energy');
  const kwh = (acc: PlatformAccessory) => energyOf(acc)?.characteristics.find((c) => c.UUID === TOTAL)?.value;

  test('energy: this month\'s use on an Eve Consumption service, for appliances LG keeps it for', async (t) => {
    const hb = await homebridge(t);
    hb.lg.energy['device-1'] = { properties: ['energyUsage'], wh: 12345 };
    const platform = await hb.start();
    await until(() => hb.lg.energyQueries.length > 0);
    const month = `${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    assert.deepEqual(hb.lg.energyQueries, [`property=energyUsage&period=MONTHLY&startDate=${month}&endDate=${month}`]);
    const washer = hb.calls.registered.find((a) => a.displayName === 'Front Load Washer')!;
    await until(() => kwh(washer) === 12.345);
    assert.equal(energyOf(washer)!.getCharacteristic(C.ConfiguredName).value, 'Front Load Washer Energy', 'a name for Eve to show');
    // Not on the washer's valve, where Eve doesn't show it
    assert.ok(!washer.getService(S.Valve)!.characteristics.some((c) => c.UUID === TOTAL));
    assert.ok(hb.lines.includes('info: [Front Load Washer] Energy use this month is shown in the Eve app (LG updates it daily).'));
    // The dryer: LG keeps no figures for it, so nothing is added and nothing is logged above debug
    const dryer = hb.calls.registered.find((a) => a.displayName === 'Dryer')!;
    assert.equal(energyOf(dryer), undefined);
    assert.ok(!hb.lines.some((l) => l.includes('[Dryer] Energy') && !l.startsWith('debug')));
    platform.stop();
  });

  test('energy: 1.0.0\'s figure on the valve and 1.0.2\'s outlet are replaced by the Eve Consumption service', async (t) => {
    const hb = await homebridge(t);
    hb.lg.energy['device-1'] = { properties: ['energyUsage'], wh: 2000 };
    const first = await hb.start([], { energy: false });
    first.stop();
    const cached = hb.calls.registered.splice(0);
    const washer = cached.find((a) => a.displayName === 'Front Load Washer')!;
    // As 1.0.0 left it (the figure on the valve) and 1.0.2 (an "energy" outlet tile)
    washer.getService(S.Valve)!.addCharacteristic(totalConsumption(hb.api as unknown as API));
    washer.addService(S.Outlet, 'Front Load Washer energy', 'energy');
    const platform = await hb.start(cached);
    await until(() => kwh(washer) === 2);
    assert.ok(!washer.getService(S.Valve)!.characteristics.some((c) => c.UUID === TOTAL));
    assert.equal(washer.getServiceById(S.Outlet, 'energy'), undefined, '1.0.2\'s outlet removed');
    platform.stop();
  });

  test('energy: turned off in the settings, LG isn\'t asked and an earlier figure is taken off', async (t) => {
    const hb = await homebridge(t);
    hb.lg.energy['device-1'] = { properties: ['energyUsage'], wh: 1000 };
    const first = await hb.start();
    const washer = hb.calls.registered.find((a) => a.displayName === 'Front Load Washer')!;
    await until(() => kwh(washer) === 1);
    first.stop();
    const cached = hb.calls.registered.splice(0);
    const queries = hb.lg.energyQueries.length;
    await hb.start(cached, { energy: false });
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(hb.lg.energyQueries.length, queries);
    assert.equal(energyOf(washer), undefined);
  });

  test('energy: a failed daily check is tried again within the hour', async (t) => {
    const hb = await homebridge(t);
    hb.lg.energy['device-1'] = { properties: ['energyUsage'], wh: 1000 };
    hb.lg.failPath = /^devices\/energy\/device-1\/usage/;
    const platform = await hb.start();
    await new Promise((r) => setTimeout(r, 50));
    const washer = platform.machines.find((m) => m.device.deviceId === 'device-1')!;
    const timer = washer.energyTimer as unknown as { _idleTimeout: number } | undefined;
    assert.equal(timer?._idleTimeout, 3600_000);
    platform.stop();
  });

  test('energy: LG not answering is tried again later; a model without figures isn\'t', async (t) => {
    const hb = await homebridge(t);
    hb.lg.energy['device-1'] = { properties: ['energyUsage'], wh: 1000 };
    hb.lg.failPath = /^devices\/energy\/device-1\/profile/;
    const platform = await hb.start();
    await new Promise((r) => setTimeout(r, 50));
    const washer = platform.machines.find((m) => m.device.deviceId === 'device-1')!;
    const dryer = platform.machines.find((m) => m.device.deviceId !== 'device-1')!;
    assert.ok(washer.energyTimer, 'a retry is scheduled');
    assert.equal(dryer.energyTimer, undefined, 'LG says the dryer has none: no retry');
    hb.lg.failPath = null;
    await platform.setupEnergy(washer);
    assert.equal(hb.lg.energyQueries.length, 1);
    platform.stop();
  });

  test('LG answering an empty list: nothing removed until it says so three times in a row', async (t) => {
    const hb = await homebridge(t);
    await hb.start();
    const cached = hb.calls.registered.splice(0);
    hb.lg.devices = [];
    const platform = await hb.start(cached);
    assert.equal(hb.calls.unregistered.length, 0);
    assert.ok(hb.lines.some((l) => l.startsWith('error: LG listed no appliances on this account. Trying again in 1 min')));
    await platform.discover();
    assert.equal(hb.calls.unregistered.length, 0);
    await platform.discover();
    assert.deepEqual(hb.calls.unregistered.map((a) => a.displayName), ['Front Load Washer', 'Dryer']);
  });

  test('an appliance missing from a listing stays (with a fault) and is set up again when LG lists it again', async (t) => {
    const hb = await homebridge(t);
    await hb.start();
    const cached = hb.calls.registered.splice(0);
    const all = [...hb.lg.devices];
    hb.lg.devices = all.filter((d) => d.deviceInfo.alias !== 'Dryer');
    const platform = await hb.start(cached);
    assert.equal(hb.calls.unregistered.length, 0, 'not removed after one listing without it');
    assert.ok(hb.lines.some((l) => l.startsWith('warn: [Dryer] LG didn\'t list this appliance. It stays in the Home app')));
    const valve = cached.find((a) => a.displayName === 'Dryer')!.getService(S.Valve)!;
    assert.equal(valve.getCharacteristic(C.StatusFault).value, C.StatusFault.GENERAL_FAULT);
    await assert.rejects(valve.getCharacteristic(C.Active).handleSetRequest(1));
    assert.ok(hb.lines.some((l) => l.startsWith('warn: [Dryer] Not set up yet')));
    await platform.checkMissing();
    assert.equal(hb.calls.unregistered.length, 0, 'nor after two');
    // Listed again: set up, on the same accessory
    hb.lg.devices = all;
    await platform.checkMissing();
    assert.ok(hb.lines.includes('info: [Dryer] LG lists it again: setting it up.'));
    assert.ok(platform.machines.some((m) => m.device.deviceInfo.alias === 'Dryer'));
    assert.equal(hb.calls.registered.length, 0, 'no new accessory');
    assert.equal(hb.calls.unregistered.length, 0);
  });

  test('an appliance missing from three listings in a row is removed', async (t) => {
    const hb = await homebridge(t);
    await hb.start();
    const cached = hb.calls.registered.splice(0);
    hb.lg.devices = hb.lg.devices.filter((d) => d.deviceInfo.alias !== 'Dryer');
    const platform = await hb.start(cached);
    await platform.checkMissing();
    assert.equal(hb.calls.unregistered.length, 0);
    await platform.checkMissing();
    assert.deepEqual(hb.calls.unregistered.map((a) => a.displayName), ['Dryer']);
    assert.ok(hb.lines.includes('info: Removed "Dryer": LG hasn\'t listed it 3 times in a row, so it\'s no longer on the account.'));
    // Nothing missing any more: no further checks
    const requests = hb.lg.requests.length;
    await platform.checkMissing();
    assert.equal(hb.lg.requests.length, requests);
  });

  test('an empty list while an appliance is missing isn\'t counted against it', async (t) => {
    const hb = await homebridge(t);
    await hb.start();
    const cached = hb.calls.registered.splice(0);
    const all = [...hb.lg.devices];
    hb.lg.devices = all.filter((d) => d.deviceInfo.alias !== 'Dryer');
    const platform = await hb.start(cached);
    hb.lg.devices = [];
    await platform.checkMissing();
    await platform.checkMissing();
    assert.equal(hb.calls.unregistered.length, 0, 'two empty lists after one without it: kept');
    hb.lg.devices = all.filter((d) => d.deviceInfo.alias !== 'Dryer');
    await platform.checkMissing();
    assert.equal(hb.calls.unregistered.length, 0, 'the second real list without it');
    await platform.checkMissing();
    assert.deepEqual(hb.calls.unregistered.map((a) => a.displayName), ['Dryer'], 'the third');
    // Stopped: a check still running removes nothing
    platform.stop();
    const requests = hb.lg.requests.length;
    await platform.checkMissing();
    assert.equal(hb.lg.requests.length, requests);
  });

  test('LG not answering for an appliance\'s details: its accessory shows a fault, and setup is tried again', async (t) => {
    const hb = await homebridge(t);
    await hb.start();
    const cached = hb.calls.registered.splice(0);
    hb.lg.failPath = /device-1\/profile$/;
    const platform = await hb.start(cached);
    assert.deepEqual(platform.machines.map((m) => m.device.deviceInfo.alias), ['Dryer']);
    assert.equal(hb.calls.unregistered.length, 0);
    const washer = cached.find((a) => a.displayName === 'Front Load Washer')!;
    assert.equal(washer.getService(S.Valve)!.getCharacteristic(C.StatusFault).value, C.StatusFault.GENERAL_FAULT);
    assert.ok(hb.lines.some((l) => l.startsWith('error: [Front Load Washer] Couldn\'t set up') && l.includes('Trying again shortly')));
    hb.lg.failPath = null;
    await platform.retrySetups();
    assert.deepEqual(platform.machines.map((m) => m.device.deviceInfo.alias), ['Dryer', 'Front Load Washer']);
    assert.equal(hb.calls.registered.length, 0, 'the cached accessory is reused, not added twice');
    assert.equal(washer.getService(S.Valve)!.getCharacteristic(C.StatusFault).value, C.StatusFault.NO_FAULT);
    assert.ok(hb.lines.includes('info: [Front Load Washer] Set up now.'));
  });

  test('every appliance failing to set up: no "nothing supported" warning', async (t) => {
    const hb = await homebridge(t);
    hb.lg.failPath = /profile$/;
    await hb.start();
    assert.ok(!hb.lines.some((l) => l.includes('No supported LG appliances')));
  });

  test('other appliance types: left out unless "Experimental appliances" is on, with how to try them', async (t) => {
    const hb = await homebridge(t);
    hb.lg.devices.push({ deviceId: 'fridge', deviceInfo: { deviceType: 'DEVICE_REFRIGERATOR', alias: 'Fridge', modelName: 'X' }, profile: {}, state: {} });
    await hb.start();
    assert.equal(hb.calls.registered.length, 2);
    assert.ok(hb.lines.some((l) => l.startsWith('info: "Fridge" (DEVICE_REFRIGERATOR) isn\'t confirmed on a real appliance yet')
      && l.includes('"Experimental appliances"')));
  });

  test('experimental on: a type with nothing to show is named in the log, with how to help add it', async (t) => {
    const hb = await homebridge(t);
    hb.lg.devices.push({ deviceId: 'brew', deviceInfo: { deviceType: 'DEVICE_HOME_BREW', alias: 'Brewer', modelName: 'X' }, profile: {}, state: {} });
    await hb.start([], { experimental: true });
    assert.equal(hb.calls.registered.length, 2);
    assert.ok(hb.lines.some((l) => l.startsWith('info: "Brewer" (DEVICE_HOME_BREW) isn\'t supported yet') && l.includes('lg-thinq-diagnostics')));
  });

  test('an untested laundry type is added and marked experimental; a two-drum one gets one accessory per drum', async (t) => {
    const hb = await homebridge(t);
    const washer = hb.lg.devices[0];
    const drum = (loc: string) => ({ ...(washer.profile as { property: Record<string, unknown>[] }).property[0], location: { locationName: loc } });
    hb.lg.devices = [{ deviceId: 'combo', deviceInfo: { deviceType: 'DEVICE_WASHCOMBO_MAIN', alias: 'Combo', modelName: 'WC' },
      profile: { property: [drum('MAIN'), drum('MINI')] }, state: [] }];
    await hb.start();
    assert.deepEqual(hb.calls.registered.map((a) => a.displayName), ['Combo Main', 'Combo Mini']);
    assert.ok(hb.lines.some((l) => l.startsWith('warn: [Combo] DEVICE_WASHCOMBO_MAIN support is experimental')));
  });

  test('a rejected token: a warning with advice, and a fault after repeated failures', async (t) => {
    const hb = await homebridge(t);
    const platform = await hb.start();
    hb.lg.failWith = [401, '1218', 'Invalid token'];
    const machine = platform.machines[0];
    for (let i = 0; i < 3; i++) { await platform.poll(machine); }
    assert.ok(hb.lines.some((l) => l.startsWith('warn: [Front Load Washer] Couldn\'t get its state from LG: HTTP 401') && l.includes('Check the personal access token')));
    assert.ok(hb.lines.includes('warn: [Front Load Washer] Unreachable for 3 checks in a row; the Home app shows it with a fault until it answers.'));
    const valve = machine.units[0].valve;
    assert.equal(valve.getCharacteristic(C.StatusFault).value, C.StatusFault.GENERAL_FAULT);
    hb.lg.failWith = null;
    await platform.poll(machine);
    assert.ok(hb.lines.includes('info: [Front Load Washer] Reachable again.'));
    assert.equal(valve.getCharacteristic(C.StatusFault).value, C.StatusFault.NO_FAULT);
  });

  test('a cycle seen through the API: time left on the tile; the end triggers done', async (t) => {
    const hb = await homebridge(t);
    const platform = await hb.start();
    const machine = platform.machines[0];
    const set = (state: string, remain: number) => {
      hb.lg.devices[0].state = [{ runState: { currentState: state }, timer: { remainHour: 0, remainMinute: remain, totalHour: 1, totalMinute: 0 },
        remoteControlEnable: { remoteControlEnabled: false }, location: { locationName: 'MAIN' } }];
    };
    set('SPINNING', 7);
    await platform.poll(machine);
    const acc = machine.units[0];
    assert.equal(acc.valve.getCharacteristic(C.RemainingDuration).value, 420);
    assert.equal(acc.valve.getCharacteristic(C.InUse).value, C.InUse.IN_USE);
    set('END', 0);
    await platform.poll(machine);
    assert.equal(acc.doneSensor.getCharacteristic(C.ContactSensorState).value, C.ContactSensorState.CONTACT_NOT_DETECTED, 'open: finished');
  });

  test('options per appliance: the Remote Start sensor left out for one machine, kept for the other', async (t) => {
    const hb = await homebridge(t, { allowControl: true, appliances: [{ name: ' dryer ', hideRemoteStart: true }] });
    const platform = await hb.start();
    const [washer, dryer] = platform.machines.map((m) => m.units[0]);
    assert.ok(washer.remoteStartSensor, 'the washer keeps its sensor');
    assert.equal(dryer.remoteStartSensor, undefined, 'the dryer has none');
    assert.equal(dryer.accessory.getServiceById(S.OccupancySensor, 'remote-start'), undefined);
  });

  test('control on: a tap in the Home app reaches LG as a command for the right drum', async (t) => {
    const hb = await homebridge(t, { allowControl: true });
    hb.lg.devices[0].state = [{ runState: { currentState: 'RUNNING' }, timer: { remainHour: 0, remainMinute: 30 },
      remoteControlEnable: { remoteControlEnabled: true }, location: { locationName: 'MAIN' } }];
    const platform = await hb.start();
    const valve = platform.machines[0].units[0].valve;
    await valve.getCharacteristic(C.Active).handleSetRequest(0);
    const sent = hb.lg.requests.find((r) => r.method === 'POST');
    assert.equal(sent?.path, 'devices/device-1/control');
    assert.deepEqual(sent?.body, { operation: { washerOperationMode: 'STOP' }, location: { locationName: 'MAIN' } });
  });

  test('a background task that fails is logged, never left as an unhandled rejection', async (t) => {
    const hb = await homebridge(t);
    const platform = await hb.start();
    const background = (platform as unknown as { background(p: Promise<unknown>, what: string): void }).background.bind(platform);
    let unhandled = false;
    const onUnhandled = () => { unhandled = true; };
    process.on('unhandledRejection', onUnhandled);
    t.after(() => { process.off('unhandledRejection', onUnhandled); });
    background(Promise.reject(new Error('boom')), 'Checking an appliance');
    await until(() => hb.lines.includes('error: Checking an appliance failed: boom'));
    await new Promise((r) => setImmediate(r));
    assert.equal(unhandled, false);
  });

  test('live updates: connected after finding the appliances; a state update moves the tile right away', async (t) => {
    const hb = await homebridge(t);
    const broker = await new FakeBroker().start();
    t.after(() => broker.stop());
    const platform = await hb.start([], {}, broker);
    await until(() => !!platform.live?.connected);
    assert.deepEqual(hb.lg.subscribed.event, ['device-1', 'device-2']);
    const topic = broker.clients[0].topics[0];
    broker.publish(topic, { deviceId: 'device-1', deviceType: 'DEVICE_WASHER', pushType: 'DEVICE_STATUS',
      report: [{ runState: { currentState: 'RINSING' }, timer: { remainHour: 0, remainMinute: 25, totalHour: 1, totalMinute: 0 }, location: { locationName: 'MAIN' } }] });
    const washer = platform.machines[0].units[0];
    await until(() => washer.status?.state === 'RINSING');
    assert.equal(washer.valve.getCharacteristic(C.RemainingDuration).value, 25 * 60);
    assert.ok(hb.lines.includes('info: [Front Load Washer] Rinsing, 25 min left.'));
    // Scheduled checks become a backup while live updates work
    const interval = (platform as unknown as { interval(m: unknown): number }).interval.bind(platform);
    assert.equal(interval(platform.machines[0]), 120);
    assert.equal(interval(platform.machines[1]), 600);
    broker.dropAll();
    await until(() => !platform.live?.connected);
    assert.equal(interval(platform.machines[1]), 60, 'back to normal checks');
  });

  test('live alerts: the dryer\'s "drying failed" opens its problem sensor; "complete" triggers done', async (t) => {
    const hb = await homebridge(t);
    const broker = await new FakeBroker().start();
    t.after(() => broker.stop());
    const platform = await hb.start([], {}, broker);
    await until(() => !!platform.live?.connected);
    const topic = broker.clients[0].topics[0];
    const dryer = platform.machines[1].units[0];
    // The dryer finishing: drying, then LG's alerts
    platform.onLive({ deviceId: 'device-2', pushType: 'DEVICE_STATUS', report: { runState: { currentState: 'COOLING' } } });
    broker.publish(topic, { deviceId: 'device-2', pushType: 'DEVICE_PUSH', pushCode: 'DRYING_FAILED' });
    await until(() => !!dryer.problemAlert);
    assert.equal(dryer.problemSensor.getCharacteristic(C.ContactSensorState).value, C.ContactSensorState.CONTACT_NOT_DETECTED);
    broker.publish(topic, { deviceId: 'device-2', pushType: 'DEVICE_PUSH', pushCode: 'DRYING_IS_COMPLETE' });
    await until(() => dryer.done);
    assert.equal(dryer.doneSensor.getCharacteristic(C.ContactSensorState).value, C.ContactSensorState.CONTACT_NOT_DETECTED, 'open: finished');
    assert.ok(hb.lines.includes('warn: [Dryer] LG alert: Drying failed.'));
    // Unknown appliances and types are ignored quietly
    // An alert for one of two drums of the same kind goes to the one in use
    const [a, b] = [{ busy: false, wasBusy: true, alertKey: 'washer', alerts: [] as string[] }, { busy: false, wasBusy: false, alertKey: 'washer', alerts: [] as string[] }]
      .map((p) => Object.assign(p, { accessory: null, update() {}, stop() {}, alert(_k: string, c: string) { p.alerts.push(c); } }));
    platform.machines.push({ device: { deviceId: 'twin', deviceInfo: { alias: 'Twin', deviceType: 'DEVICE_WASHER', modelName: '' } }, units: [], parts: [a, b] as never, failures: 0 });
    platform.onLive({ deviceId: 'twin', pushType: 'DEVICE_PUSH', pushCode: 'WASHING_IS_COMPLETE' });
    assert.deepEqual([a.alerts, b.alerts], [['WASHING_IS_COMPLETE'], []]);
    platform.machines.pop();
    platform.onLive({ deviceId: 'nope', pushType: 'DEVICE_STATUS', report: {} });
    platform.onLive({ deviceId: 'device-2', pushType: 'DEVICE_REGISTERED' });
    assert.ok(hb.lines.some((l) => l.startsWith('debug: Live update for an appliance not in the Home app')));
  });

  test('live updates off in the settings: no connection attempted', async (t) => {
    const hb = await homebridge(t);
    const platform = await hb.start();
    assert.equal(platform.live, undefined);
    assert.ok(!hb.lg.requests.some((r) => r.path === 'route'));
  });

  test('a checked type (a real air conditioner\'s data) is added without "Experimental appliances", and controlled from the Home app', async (t) => {
    const hb = await homebridge(t);
    const dir = join(import.meta.dirname, 'fixtures', 'ha', 'air_conditioner');
    const read = (f: string): unknown => JSON.parse(readFileSync(join(dir, f), 'utf8')) as unknown;
    const info = (read('device.json') as { deviceInfo: Record<string, unknown> }).deviceInfo;
    hb.lg.devices.push({ deviceId: 'ac-1', deviceInfo: info, profile: read('profile.json'), state: read('status.json') });
    const platform = await hb.start();
    assert.deepEqual(hb.calls.registered.map((a) => a.displayName), ['Front Load Washer', 'Dryer', 'Test air conditioner']);
    assert.ok(!hb.lines.some((l) => l.includes('isn\'t confirmed on a real appliance')));
    assert.ok(hb.lines.some((l) => l.startsWith('info: [Test air conditioner] Added as an air conditioner (DEVICE_AIR_CONDITIONER), checked against Home Assistant')));
    const ac = hb.calls.registered[2];
    const tile = ac.getServiceById(S.HeaterCooler, 'climate')!;
    assert.equal(tile.getCharacteristic(C.CurrentTemperature).value, 25);
    await tile.getCharacteristic(C.Active).handleSetRequest(0);
    const sent = hb.lg.requests.find((r) => r.method === 'POST' && r.path === 'devices/ac-1/control');
    assert.deepEqual(sent?.body, { operation: { airConOperationMode: 'POWER_OFF' } });
    // Live updates reach it too
    platform.onLive({ deviceId: 'ac-1', pushType: 'DEVICE_STATUS', report: { temperature: { currentTemperature: 23, unit: 'C' } } });
    assert.equal(tile.getCharacteristic(C.CurrentTemperature).value, 23);
    // Unreachable: the log says what the Home app really shows (its tiles have no fault)
    hb.lg.failWith = [503, '', 'Service unavailable'];
    const machine = platform.machines.find((m) => m.device.deviceId === 'ac-1')!;
    for (let i = 0; i < 3; i++) { await platform.poll(machine); }
    assert.ok(hb.lines.includes('warn: [Test air conditioner] Unreachable for 3 checks in a row; the Home app keeps showing its last values until it answers.'));
  });

  test('experimental on: a dishwasher is added as a cycle appliance', async (t) => {
    const hb = await homebridge(t);
    hb.lg.devices.push({ deviceId: 'dw', deviceInfo: { deviceType: 'DEVICE_DISH_WASHER', alias: 'Dishwasher', modelName: 'DW' },
      profile: { property: { runState: { currentState: { type: 'enum', mode: ['r'], value: { r: ['RUNNING', 'END'] } } } } },
      state: { runState: { currentState: 'RUNNING' }, timer: { remainHour: 1, remainMinute: 5 } } });
    const off = await hb.start();
    assert.equal(off.machines.length, 2, 'not without the setting');
    assert.ok(hb.lines.some((l) => l.includes('"Dishwasher" (DEVICE_DISH_WASHER) isn\'t confirmed on a real appliance yet')));
    const on = await hb.start([], { experimental: true });
    const dish = on.machines[2].units[0];
    assert.equal(dish.unit.kind, 'dishwasher');
    assert.equal(dish.valve.getCharacteristic(C.RemainingDuration).value, 65 * 60);
    assert.ok(hb.lines.some((l) => l.includes('DEVICE_DISH_WASHER support is experimental')));
  });
}

test('energy is checked once a day, at a random time between 01:00 and 06:00', () => {
  const at = (h: number, m = 0) => new Date(2026, 10, 23, h, m);
  const hours = (ms: number) => ms / 3600_000;
  assert.equal(hours(untilNextEnergyCheck(at(0), 0)), 1, 'just after midnight: 01:00 today');
  assert.equal(hours(untilNextEnergyCheck(at(0), 0.999999)), 6 - 0.000005, 'up to 06:00');
  assert.equal(hours(untilNextEnergyCheck(at(12), 0)), 13, 'in the afternoon: 01:00 tomorrow');
  assert.equal(hours(untilNextEnergyCheck(at(3), 0.2)), 23, 'already past today\'s 02:00: tomorrow\'s');
});
