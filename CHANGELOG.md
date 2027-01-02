# Changelog

## 3.3.3 - 2027-01-02

Fixes from Homebridge's code review.

- **Fixed: turning an oven off right after starting it did nothing**, from its thermostat or its main tile. Off compared the tap with the oven's last state from LG, which is still "not running" just after a start, so STOP wasn't sent, and a start still waiting (up to 0.4 s for a temperature from the same scene) wasn't cancelled: the oven heated anyway. Now off cancels a waiting start, and sends STOP for a start sent moments ago that LG doesn't report yet. A second start in that time isn't sent twice, and a start LG refused doesn't count: heat sends it again.
- **An appliance missing from LG's list stays in the Home app** until three lists in a row leave it out (an empty list already needed three, and doesn't count here). Meanwhile washers, dryers and other cycle appliances show a fault, and it's set up again as soon as LG lists it. It was removed at once, with its room and automations. An ignored appliance is still removed right away.
- **A tap on an appliance that isn't set up yet** (LG couldn't be reached at startup, or didn't list it) gets "No Response" and a log line instead of nothing.
- **The log says what the Home app shows** when an appliance is unreachable: washers, dryers and other cycle appliances show a fault; the other types keep their last values (the log said "a fault" for all).

## 3.3.2 - 2026-12-01

No change to how the plugin works.

- The licence is now Apache-2.0, like the author's other plugins and the Homebridge plugin template (it was MIT).

## 3.3.1 - 2026-11-29

No change to how the plugin works.

- npm's description of the plugin is worded like the author's other plugins.
- Development only: the local test Homebridge no longer keeps the Homebridge UI's login file; three leftovers of Homebridge's plugin template are gone.

## 3.3.0 - 2026-11-28

No change to how appliances work: the same accessories, LG requests, settings page and `lg-thinq-diagnostics` output as 3.2.0.

- Published as an ES module, on the author's Homebridge plugin template (which is built on Homebridge's own), like the author's other plugins.
- Development only: the template's TypeScript and lint setup; `npm run watch` runs a local Homebridge that restarts on every change.

## 3.2.0 - 2026-11-27

Requires Homebridge 2; nothing else changes in how the plugin works.

- **Requires Homebridge 2** (2.0.0 or later). Homebridge 1.6 to 1.11 are no longer supported; on Homebridge 1, stay on 3.1.2: the Homebridge UI still offers this update, with a warning that it needs Homebridge 2.
- README: Requirements, Development and License sections in the same style as the other plugins.
- Development only: the same checks, lint setup, issue forms and package layout as the author's other plugins (`npm run verify` also checks the settings schema, the README's JSON examples and Homebridge's plugin rules; oxlint 1.95.0); after a stable release, npm's `beta` tag is removed when it points at an older version; CI no longer fails when npm's registry gives a broken answer for a development-only package. The test run on Homebridge 1.8 (`npm run test:homebridge1`) is removed.

## 3.1.2 - 2026-11-27

### Changed
- npm and Homebridge's plugin search: the description names all the supported appliances
  (washers and dryers, air conditioners, dehumidifiers and range hoods), with keywords for them.
  The README has CI and downloads badges.
- An error from LG's API whose code or message isn't text is logged without "[object Object]";
  the diagnostics tool lists appliances the same way. Nothing else changes.
- Development only: CI and releases use the same shared workflows as the other plugins (cached
  packages, release notes from this changelog); the linter checks for values that would show as
  "[object Object]" (no-base-to-string).

## 3.1.1 - 2026-11-27

### Added
- Dryers, log only for now: how far each dry ran past the dryer's own first estimate (taken 5
  minutes in), and whether 2 of the latest 3 ran past the vent check's percentage. A sign of a
  restricted vent that doesn't depend on the program (Normal, Bedding, Towels…) or the load. The
  "Dryer Check Vent" sensor isn't affected; once it's been checked on real dries, it can count too.

## 3.1.0 - 2026-11-27

### Added
- **Power switch** (optional: Washers, dryers and other cycle appliances → Power switch, or per
  appliance): a "Washer Power" switch, on while the machine is on. Switching it off turns the
  machine off. Not during a running cycle (pause it first), so a stray tap or scene can't end a
  wash; LG's API can't turn a machine on. Needs "Allow starting and pausing". No existing tiles change.
- Heat pumps: **flow and return temperature** sensors (the water leaving and coming back), when
  the heat pump reports them, as Home Assistant shows them.
- A delay set by its finish time (common on US washers): the log says when the cycle finishes, as
  it already said when a delayed start begins.
- README: washers and dryers compared side by side with homebridge-lg-thinq and Home Assistant,
  and what Home Assistant shows that this plugin doesn't (checked against its code for every
  appliance type), with the reason.

### Fixed
- LG's **water leak** alert, and a humidifier's "out of water" alert, now open the appliance's
  problem sensor (where it has one) and are logged as warnings; before, they were only logged. A
  humidifier whose alerts include "out of water" gets a problem sensor for it (off again once it's
  switched off and on, as for a dehumidifier's full tank).

## 3.0.0 - 2026-11-27

### Breaking
- Only for `config.json` edited by hand or kept in a backup: its settings have new names
  (grouped, below); use those from then on.
- Otherwise nothing to do. Your 2.x settings keep working as they are (the plugin reads both
  shapes, with the same result), and the settings screen converts them to the groups when you open
  it: press Save to keep that. A row under Options per appliance with no name (2.x's screen could
  save one) applied to nothing and is dropped.
- No tile, sensor, switch or identifier changes: scenes, automations and notifications stay.

### Changed
- **Settings, grouped.** `config.json` now keeps them the way the settings screen shows them:
  `general` (allowControl, liveUpdates, energy, sensorType, experimental, extraControls),
  `laundry` (phaseSensors, doneHoldMinutes), `washer` (tubCleanAfter), `dryer` (lintFilterAfter,
  lintFilterAutoClear, ventCheckPercent) and `polling` (idle, running; were pollInterval and
  runningPollInterval).

### Added
- **Everything per appliance.** Under Advanced → Options per appliance, each appliance can have its
  own sensor type, energy, phase sensors, "Done" hold, Remote Start sensor, starting and pausing,
  tub clean and lint reminders, and vent check, besides the air conditioner options and extra
  switches. A row has a type and shows only the options for it; anything left at None uses the
  general setting.
- **Add my appliances.** After Check token, one button adds a row for every appliance on your LG
  account, with its name and type.

## 2.0.3 - 2026-11-27

### Fixed
- Settings screen on a new install: it showed only the sign-in steps, with no fields (no token box,
  no settings), because the Homebridge UI shows the form only for settings that already exist. It
  now starts them, so everything can be set from the first visit.
- Settings screen: **Phase sensors** showed a heading with nothing under it, so none could be
  chosen there. Each phase is now a checkbox: tick to add its sensor, untick to remove it.

## 2.0.2 - 2026-11-27

### Fixed
- Settings screen: *Options per appliance* no longer saves a blank row you never touched. The
  screen always shows one row there, and its on/off switches were saved as "off". They're now
  drop-downs that start at "None" ("Extra switches": the general setting; "Room temperature sensor":
  not added; "Remote Start sensor": kept), so an untouched row holds nothing and isn't saved.
  Settings already saved keep working as they are. A saved blank row has no appliance name, so it
  never applied to anything; it can be deleted.

## 2.0.1 - 2026-11-27

### Fixed
- Renaming an appliance in the ThinQ app (say "Front Load Washer" to "Washer") now renames its
  tiles and sensors at the next Homebridge restart ("Washer Finished"), and Eve's energy section;
  before, they kept the old name. Names changed in the Home app are kept. The log notes the
  rename.

## 2.0.0 - 2026-11-27

One setting for how the Finished, Error and reminder sensors show, and contact sensors by default,
so iOS's notifications name them. The only change that needs anything from you is below.

### Breaking
- The Finished (was Done), Tub Clean Due, Clean Lint Filter, Check Vent and Rinse Aid Low sensors
  are now **contact sensors** (open = on), like the Error sensor already was, unless you choose
  otherwise. Each is replaced on the first start of 2.0 (the log says which), keeping its name:
  **turn its notifications on again** in the Home app, and **check automations** that used it
  ("Opened" instead of "Occupancy Detected").
- Prefer occupancy sensors (they read better in Eve)? Set **Sensors show as** to occupancy before
  updating, or after (the sensors are then replaced once more). A 1.x choice of occupancy for
  "Problem sensors show as" carries over.

### Changed
- **Sensors show as** (one setting) replaces "Problem sensors show as" and "Done and reminder
  sensors show as": contact sensors (the default) or occupancy sensors, for the Finished, Error
  and reminder sensors together. For occupancy sensors iOS's notifications only say "There is
  activity in <room>"; contact sensors are named ("Dryer Finished opened").
- Within 2.x, as within 1.x, updates don't rename or remove tiles, sensors or settings.

## 1.0.20 - 2026-11-27

### Changed
- Sensor names that read well in notifications, in title case: "Washer Finished" (was Done),
  "Washer Error" (Problem), "Washer Tub Clean Due" (Tub Clean), "Washer Ready To Start" (Remote
  Start), "Dryer Clean Lint Filter" (Lint Filter) and "Dryer Check Vent" (Vent Check). Sensors still
  showing the earlier default name get the new one; names changed in the Home app are kept. Only
  the names change: automations and scenes are unaffected.

## 1.0.19 - 2026-11-27

### Added
- **Done and reminder sensors show as** (setting): occupancy sensors (as before, the default) or
  contact sensors (open = done / due) for Done, Tub Clean, Lint Filter, Vent Check and Rinse Aid.
  For occupancy sensors iOS's notifications only say "There is activity in <room>", the same for
  all of them; contact sensors are named ("Dryer Done opened"). Changing it replaces those sensors:
  set their notifications and automations again.

### Fixed
- The Problem sensor stayed on after a machine error was over (the door closed and the cycle
  cancelled, say), until the next cycle or switching off: LG's "error during washing" alert kept
  it. It now goes off with the error, and when the machine is back to ready.

## 1.0.18 - 2026-11-27

### Added
- Dryers: **Lint filter reminder goes off when the dryer starts again** (off by default), a simple
  reminder without the "Lint Filter Cleaned" button: the lint filter sensor comes on after the dries
  you set and goes off when the next dry starts. With the reminder after 1 dry, it comes on after
  every dry.

## 1.0.17 - 2026-11-26

### Fixed
- Dryers: the lint filter reminder could count one dry twice, when LG's "drying complete" alert
  came during cool-down, before the end; the reminder then came on early. A dry now counts once,
  also across a Homebridge restart during cool-down (and its time for the vent check is taken once).
- Settings screen: *Options per appliance* now shows "Washer, dryer: leave out the Remote Start
  sensor"; it worked in config.json but couldn't be set on the screen.

### Changed
- The `lg-thinq-diagnostics` command prints its report instead of saving `lg-diagnostics.json`
  in the current folder; `--out FILE` saves it to a file you name. Its prompts and messages go to
  standard error, so the printed report is clean JSON.

## 1.0.16 - 2026-11-26

### Added
- Dryers, optional (both off by default):
  - **Lint filter reminder**: a "Lint Filter" sensor on after the number of dries you set, and a
    "Lint Filter Cleaned" button that starts the count again. LG's API doesn't report the filter,
    so the plugin counts finished dries itself, across restarts.
  - **Vent check**: a "Vent Check" sensor on when recent dries take clearly longer than usual (the
    percentage you set; 30 is a good start), a common sign of a blocked vent. LG's dryers report
    restricted airflow only on their display, so the plugin times each dry (without pauses) and
    learns the usual time from the first 8. It's an estimate: big or wet loads take longer too, so
    it needs two slow dries among the latest three.

## 1.0.15 - 2026-11-26

### Added
- The log says when LG's cycle count restarts after a Tub Clean ("LG's count restarted at 0 (was
  23): Tub Clean done, the reminder is off."); until now that happened silently. Checked on the
  tested washer: its count went 23 → 0 at the end of a Tub Clean.

### Fixed
- The first wash after a Tub Clean is logged ("LG now counts 1 cycle."); counts going up from 0
  weren't.

## 1.0.14 - 2026-11-26

No change to how the plugin works.

### Changed
- Development only: the linter again runs ESLint's no-dupe-args and no-octal (through a small
  local oxlint plugin), so it checks everything the old ESLint setup did; oxlint-tsgolint
  7.0.2007 → 7.0.2008.

## 1.0.13 - 2026-11-26

No change to how the plugin works: the compiled plugin is identical to 1.0.12's.

### Changed
- Development only: built with TypeScript 7 (the native compiler) and linted with oxlint instead
  of TypeScript 6 and ESLint, with the same rules. CI retries npm's package signature check up to
  3 times, because npm's registry sometimes answers it with an invalid response.

## 1.0.12 - 2026-11-26

No change to how the plugin works.

### Changed
- Development only: CI runs the tests on Node 22, 24 and 26 in a single check.

## 1.0.11 - 2026-11-26

No change to how the plugin works.

### Changed
- New icon: a washer with a climate badge, for laundry and air conditioners.

## 1.0.10 - 2026-11-26

Maintenance release. No change to how the plugin works.

### Changed
- Background tasks (scheduled checks, live updates, energy checks) now share one error handler
  that logs any failure with what was being done.
- An air conditioner's pending switch-on is cleared when Homebridge shuts down.

### Documentation
- README: describes the official API as LG's supported, documented API.
- Verified checklist: links the current requirements page and updates the testing notes.

## 1.0.9 - 2026-11-25

The first release published to npm by GitHub Actions (npm shows it as built and signed from this
repository). No change to how the plugin works.

### Documentation
- README: how to turn on Remote Start on the tested washer and dryer; LG's 2211 "Device Timeout"
  explained (the command often worked); what was seen on real machines in *LG quirks*; Home app
  tips (one notification per finish, names, favourites); more troubleshooting rows; saving the
  plugin's log lines on a Raspberry Pi; reporting a problem.
- A fuller bug report form on GitHub, with a link to Troubleshooting when opening an issue.

### Fixed
- The tests pass on Windows: the check that the live-update certificate is saved readable only by
  Homebridge's user is skipped there, since Windows has no Unix file permissions.

## 1.0.8 - 2026-11-24

### Added
- **Setting "Problem sensors show as": contact sensors (default, as before) or occupancy
  sensors.** As an occupancy sensor, "Problem" reads like the other sensors ("Detected" = a
  problem; in Eve "Occupied") instead of a contact sensor's "Open" (Eve: "Contact: No"). For every
  appliance with a problem sensor. Changing it replaces the sensor (same name): set its
  notifications and automations again.

## 1.0.7 - 2026-11-24

From the first full cycles on a real washer and dryer.

### Changed
- **"Done" stays on after a washer switches itself off.** The washer switched itself off 30 seconds
  after finishing, which turned "Done" off too (and sent an "unoccupied" notification), so it
  couldn't show that the laundry was waiting. "Done" now stays on until the machine is next
  switched on or started, for 2 hours at most: new setting *Keep "Done" on after the machine
  switches itself off* (0 = as before), kept across a Homebridge restart. A dryer switched off from
  wrinkle care still ends it at once; ovens aren't held.
- **"Remote Start" means "waiting to be started".** LG keeps Remote Start on during a cycle, and a
  dryer turns it on by itself in wrinkle care, so the sensor showed Detected on a finished load (an
  automation starting the dryer then would begin a new cycle). It's now Detected only while the
  machine is switched on and idle, waiting to be started (not during a cycle, a pause, a delayed
  start or after finishing); pausing and resuming from the Home app work as before.
- The program-switch warning after a washer start from the Home app only looks at the first 15
  seconds (was 3 minutes). LG reports a program switch within about a second; the washer's own
  adjustment for the load comes later (seen: 65 → 53 min after 43 seconds) and could have set off a
  false warning.

### Fixed
- The cycle count in the log was one behind ("16" when LG then sent 17 in an update of its own):
  the log now says "LG now counts 17 cycles" when the count goes up.
- The error name was missing from the log ("The machine reports an error.") when LG sends it as a
  plain `"error": "DOOR_OPEN_ERROR"`; it's read now.
- At power-on LG briefly reports a cycle count of 0 before the real one; once past the tub-clean
  setting, that switched the Tub Clean sensor off and on (with a notification) every time. A 0 now
  only counts when it lasts (as after a Tub Clean).

## 1.0.6 - 2026-11-24

### Fixed
- **A refused tap no longer leaves the tile at "No Response".** After the plugin or LG refused a
  command (for example a start without Remote Start), HomeKit kept the error and the tile showed
  "No Response" (Eve: "The read/write operation failed") until Homebridge restarted. The tile now
  shows the error briefly and then works again, for every appliance type.
- **LG's "device timeout" (error 2211) isn't treated as a refusal any more.** LG sometimes answers
  with it although the appliance did what was asked (seen: the washer started). The plugin now
  logs that LG didn't confirm it and checks the appliance's state right away (a command that got
  no answer at all in time is handled the same way, logged as a warning).

- **A start or pause from the Home app shows on the tile at once**, until LG reports it (up to 30
  s), and more taps meanwhile don't send it again. A dryer took 7 seconds to report running, the
  tile stayed off, and four more starts were sent.

### Changed
- **A washer start from the Home app that switches program is logged.** LG's API can only send
  "start", and some washers then run their default program instead of the one on the dial (seen:
  Speed Wash became Normal). When the cycle time jumps by 10 minutes or more right after a start,
  the log says so. The README
  and the "Allow starting and pausing" description explain it.

## 1.0.5 - 2026-11-24

### Added
- **Options per appliance → "Washer, dryer: leave out the Remote Start sensor"**: no Remote Start
  sensor for that machine, while the others keep theirs (for example, keep the washer's and leave
  out the dryer's).

## 1.0.4 - 2026-11-24

### Changed
- **Tile and sensor names in title case**: "Washer Done", "Washer Remote Start", "AC Energy
  Saving". The appliance's own name stays as in the ThinQ app. Names you changed in the Home app
  are kept; the earlier lower-case defaults update on their own.
- The energy section in Eve is named "<name> Energy" (it showed Eve's internal type name).

### Fixed
- The Homebridge settings screen no longer warns "config validation failed" because of an empty
  **Options per appliance** entry: entries without an appliance name are now allowed (the plugin
  ignores them, as before).

## 1.0.3 - 2026-11-24

### Changed
- **Energy use without an extra Home app tile.** Back to 1.0.1's energy section (Eve's own
  Consumption service), which Eve may list in a different room from the appliance; 1.0.2's
  "<name> energy" outlet tile is removed on its own.

## 1.0.2 - 2026-11-24

### Fixed
- **Energy use in the Eve app, for real this time.** Eve didn't show 1.0.1's energy section either:
  it only shows energy on outlets. Appliances LG keeps energy figures for now get a read-only
  **"<name> energy"** outlet in the Home app (on and *in use* while the appliance runs; tapping it
  changes nothing), with this month's use as **Total Consumption** in Eve. Where 1.0.0 and 1.0.1
  put the figure is cleared on its own. Turn it off with **Energy use in the Eve app**.

## 1.0.1 - 2026-11-24

### Fixed
- **Energy use now shows in the Eve app.** 1.0.0 put it on the appliance's main tile, which Eve
  doesn't show for washers and dryers (they appear as a valve). It's now on Eve's own Consumption
  service, which Eve shows for any accessory and the Home app ignores. Nothing changes in the Home
  app; the figure moves on its own after updating.

## 1.0.0 - 2026-11-23

The first stable release: everything from the betas below, with no changes since 1.0.0-beta.1.

- **LG's official ThinQ Connect API**, signed in with a personal access token from LG (not your
  LG password), with live updates from LG and scheduled checks as a fallback.
- **Washers and dryers** (tested on real machines): time left on the tile, a "done" sensor for
  notifications, a problem sensor, optional phase sensors, a tub-clean reminder, a remote start
  sensor, and optional start, pause and resume from the Home app.
- **Air conditioners, dehumidifiers and range hoods**, checked against Home Assistant's data from
  real appliances, added automatically. Fridges, dishwashers, ovens, air purifiers and more with
  **Experimental appliances** on.
- **Energy use** in the Eve app, for appliances LG reports it for.
- A settings screen with a token check and **Copy diagnostics** for bug reports.
- **A compatibility promise**: 1.x updates never rename or remove a tile, sensor, switch or
  setting, so your scenes and automations keep working.
- Homebridge 1.6+ and 2.0, Node.js 22, 24 and 26.

## 1.0.0-beta.1 - 2026-11-23

### Changed
- **Air conditioners, dehumidifiers and range hoods are added without "Experimental appliances"**:
  they're checked against Home Assistant's data from real appliances. After this update they
  appear in the Home app on their own; to keep one out, add it to **Leave out these appliances**.
  The "Extra switches for experimental appliances" setting is now just "Extra switches" (same
  setting, nothing to change).

### Added
- Washers, dryers, dishwashers and Stylers: a **remote start** sensor, on while Remote Start is on
  at the machine (with "Allow starting and pausing" on). The log notes LG's cycle count when a cycle finishes.
- README: comparison with the other LG plugins, Home Assistant parity, privacy, and Homebridge and
  Node.js compatibility. `docs/verified-checklist.md` tracks the Homebridge Verified requirements.
- `npm run test:homebridge1` runs the tests on Homebridge 1.8.
- **Copy diagnostics** on the settings page: what LG says about each appliance, with device IDs,
  serial numbers and the token removed, ready to paste into an issue (no terminal needed).
- README: what the plugin can change on your appliances and what each needs; troubleshooting
  (from Home Assistant's and this plugin's issues); debug logging for this plugin only; a step-by-
  step move from homebridge-lg-thinq, with how the tiles map.
- **Support levels** (README, the log, the settings page's Check token): **tested** on a real
  appliance, **checked** against Home Assistant's LG integration on real-appliance data, or
  **experimental**. The tests compare what the Home app gets with what Home Assistant shows for its
  samples (air conditioners, dehumidifier, range hood, washer), read
  straight from Home Assistant's own snapshot files; the one intentional difference (air
  conditioner fan speed on units with two speed fields) is listed with its reason.
- A compatibility promise for 1.0 (README, "Updates and compatibility"): 1.x never renames or
  removes a tile, sensor, switch or setting. The tests now hold every appliance's HomeKit tiles
  and the settings to a recorded list, so a change fails until it's deliberately approved
  (`npm run surface:update`).

## 0.2.0-beta.8 - 2026-11-23

From a pass through Home Assistant's LG integration (its 127 issues and its fixes) and LG's own
toolkit and its issues: what real users of LG's official API ran into, and what Home Assistant
offers that HomeKit can show.

### Fixed (washers, dryers and other cycle appliances)
- Time left could read an hour too long below one hour: LG's live updates leave the hours out
  when they drop (instead of sending 0). Minutes that wrap round without hours now take the hour
  down by one; otherwise the hour is kept (unchanged fields are left out too).
- Some washers send "washing is complete" while still weighing the load: no longer a false "done".
  It's ignored while the machine is detecting the load; with more than 10 minutes still shown, the
  next state decides.
- Energy (Eve) is checked once a day at a random time between 1 and 6 am instead of hourly, as
  Home Assistant does, to spread the load on LG's servers; LG updates it daily.
  A failed check is tried again within the hour.

### Added (experimental appliances)
- Air conditioners: fan speed on units that report it as `windStrengthDetail` (`windStrength`
  stays preferred where both exist, as it has Auto); newer units' airflow styles as switches
  (forest wind, air guide, high ceiling, swirl…); errors on the problem sensor, where the unit reports them;
  picking a mode while it's off switches it on in that mode (LG refuses a mode change while off).
- Humidifiers: auto, sleep, hygiene dry, warm mist, mood lamp and display light switches;
  temperature and air quality sensors.
- Ventilators: CO₂ (the Home app's alarm above 1,000 ppm), PM2.5/PM10 and temperature.
- AeroTower: display light switch.
- Fridges: power saving as a switch, Sabbath mode as a status sensor (LG doesn't allow changing
  it), up to three water filters plus the air filter, ON/OFF settings such as rapid freeze as
  switches.
- Wine cellars: the light (refused, with a message, while LG blocks light control) and optimal
  humidity.
- Water heaters: their modes (heat pump, turbo, vacation…) as switches.
- Cooktops: each burner's level and time left in the log.
- Stick vacuums: battery and charging.

### Checked
- An independent review before release; fixed from it: a scene that switches an air conditioner
  off while setting its mode no longer switches it back on (a mode picked while off waits briefly
  for the same action's on/off), the hour rule above, a held instead of dropped early "finished"
  alert, energy retries, water heater mode switches only undoing their own mode, and the wine
  cellar light kept within LG's range.

### Notes
- Home Assistant users report that on some washers a start through LG's official API runs the
  default program instead of the one on the dial (LG hasn't answered); see the README.

## 0.2.0-beta.7 - 2026-11-23

Closing the gap with the other LG plugins, where LG's official API allows it.

### Added
- **Ovens** (experimental): a thermostat per cavity. Heat (or the main tile) starts the oven at the
  set temperature (350 °F or 175 °C until one is chosen; in its current cook mode, or bake), off
  stops it, and a new temperature while it's cooking is sent at once, in the oven's own unit. A
  paused or self-cleaning oven is never restarted from the Home app. LG doesn't report the actual
  oven temperature, so the set one shows. Needs "Allow starting and pausing" and remote control on
  at the oven.
- **Cooktops** (experimental): an "in use" sensor and one per burner, for "the stove is still on"
  notifications and automations, and an "all burners off" button on models LG allows it for.
  Before, cooktops only got the basic tile.
- **Options per appliance** (Advanced): extra switches on or off for one appliance; for air
  conditioners, cooling or heating only, which way the tile's swing moves (up-down, left-right
  or both; the other direction gets a switch), and a room temperature sensor.
- **Energy use** in the Eve app: this month's kWh on the main tile, for appliances LG keeps it for
  (checked hourly; LG updates it with a delay). On by default; a setting turns it off and takes
  the figure off the tiles.
- Air purifiers: a **turbo** switch (the fastest setting stays off the speed slider). AeroTower:
  **warm mode** and **UV nano** switches, its own modes, and a temperature sensor.

### Checked
- An independent review of these additions, before release; its findings are fixed here: a
  paused oven isn't resumed by a temperature change, self-cleaning isn't treated as cooking, the
  main tile can't start an oven without a temperature, a temperature chosen in the Home app isn't
  replaced by an old one, the cooktop "all off" button is found where LG puts it, TURBO stays off
  the speed slider, energy is retried after a failure, and a cooling- or heating-only air
  conditioner left in another mode is switched to it when turned on.

### Fixed
- Ovens and microwaves: DONE and CLEANING_IS_DONE count as finished, PAUSED as paused, and an
  oven cooling down after cooking no longer shows as running.

## 0.2.0-beta.6 - 2026-11-23

### Fixed (from an independent code review; these were listed by mistake in 0.2.0-beta.5's release notes)
- An odd or empty appliance list from LG no longer removes accessories from the Home app: an
  unreadable list is retried, and an empty one must repeat three times before anything is removed.
- An appliance whose setup fails at startup (LG not answering) now shows a fault and is set up
  again automatically, instead of staying frozen until Homebridge restarts.
- No more false "done" when a cycle is stopped in its first minute (before LG knows the time), or
  after the washer's automatic freeze protection runs.
- A malformed message from LG's message server, or an error while applying a live update, can no
  longer crash Homebridge.
- An internet outage no longer throws away a working live-update certificate.
- On a twin washer, a "complete" alert marks only the drum that was in use.
- After LG asks to slow down (too many requests), checks wait 10 minutes.
- Experimental appliances: no HAP warnings when first added; an air conditioner reporting its
  range only in °F gets the right limits; an oven "preheating complete" isn't shown as done; the
  basic appliance's problem sensor closes again.
- Check token: WashTowers and other laundry types are marked as added automatically.
- Live updates stay off, with a warning, if Homebridge gives no storage folder (they never write
  elsewhere).
- Removed a test certificate file that had been committed by mistake.

### Changed
- Sign-in steps (README, settings page): choose your country at the top of the token page first,
  since it decides which LG sign-in you get; use the same country in the plugin's settings.

## 0.2.0-beta.5 - 2026-11-23

### Added
- **Check token** in the plugin's settings: step-by-step sign-in help, and a button that tries the
  token with LG and lists the appliances it can see and how well each is supported, before you
  save or restart.
- The log now starts with who LG signed in and what it found, for example
  `Signed in to LG (US): found Front Load Washer, Dryer.`
- LG's error codes now come with what to do (new terms to accept, wrong country, a missing
  permission, an offline appliance, Remote Start), and a README section on signing in.

## 0.2.0-beta.4 - 2026-11-23

### Added
- **Microwaves** (experimental): running and time left to the second, a "done" sensor and LG's
  done alert, as well as the vent fan and light. LG's API doesn't give the cooking mode, power level
  or temperature.
- **Dishwashers**: the course (for example Eco) and a delayed start ("starts in 2 h 30 min") in
  the log. Time left now counts seconds where an appliance reports them.

### Fixed
- README: how to run `lg-thinq-diagnostics` on a Homebridge Raspberry Pi or Docker setup, where
  plugins are installed in Homebridge's own folder rather than globally.

## 0.2.0-beta.3 - 2026-11-23

### Added
- **Air conditioner extras** (experimental appliances), for what a unit offers through LG's official
  API: switches for air purify, energy saving, the display light, left-right swing, jet mode, dry
  mode and fan mode; air quality (PM2.5, PM10), humidity and filter sensors; and separate heating
  and cooling set points in auto mode on units with two set points.
- **Air purifier**: auto or manual mode on the tile, a sleep mode switch, and a humidity sensor.
- New setting **Extra switches for experimental appliances** (on by default) to leave the switches
  out.

## 0.2.0-beta.2 - 2026-11-23

### Added
- **Auto fan speed** (experimental appliances): for air conditioners, air purifiers and fans that
  offer it, Auto sits at the top of the speed slider, after the named speeds. A Low / Medium /
  High / Auto unit is 25 / 50 / 75 / 100 %, as in homebridge-lg-thinqconnect-ac.

## 0.2.0-beta.1 - 2026-11-23

### Added
- **Experimental appliances** (new setting, off by default): air conditioners, refrigerators and wine
  cellars, dishwashers, Stylers, ovens, dehumidifiers, humidifiers, air purifiers, ceiling fans,
  ventilators, range hoods and over-the-range microwaves, water heaters, heat pumps and robot vacuums,
  plus a basic fallback (on/off, temperatures, humidity, problem alerts) for any other type. See the
  README's table for what each shows. Built from LG's documentation, Home Assistant's integration and
  its sample data from real air conditioners, an air purifier, a dehumidifier and a range hood, and
  the MIT-licensed air conditioner and heat pump plugins. Not yet confirmed by users: reports welcome.
- Dishwashers get door and "rinse aid low" sensors.
- LG alerts about a full or empty tank now open the problem sensor too.

### Changed
- Appliance types other than washers and dryers are no longer just named in the log: with the new
  setting on, they're added; without it, the log says how to try them.

## 0.1.0-beta.3 - 2026-11-23

### Added
- **Tub clean reminder** (optional, off by default): a "tub clean" sensor on washers that count
  their cycles, detected once LG's count reaches the number you set (for example 30). Turn on
  notifications for it as a reminder. The log notes when it's due.

## 0.1.0-beta.2 - 2026-11-23

### Added
- **Live updates from LG** (on by default): state changes and alerts arrive the moment they
  happen, instead of at the next check. LG's "washing complete" and "drying complete" alerts
  trigger the done sensor right away; "drying failed" and "error during washing" open the problem
  sensor until the next cycle starts or the machine is switched off. Scheduled checks continue as a
  backup (every 10 minutes idle, 2 minutes during a cycle, while live updates work). The plugin
  reconnects on its own after a drop and still has no dependencies to install.

### Changed
- Friendlier words in the log and phase sensor names: Paused, Ready, Detecting load, Finished, and
  Washing or Drying for the main phase.

## 0.1.0-beta.1 - 2026-11-23

First version.

### Added
- LG washers and dryers in Apple Home through LG's official ThinQ Connect API, signed in with a
  personal access token: time left on the machine's tile, a "done" sensor for a notification
  when a cycle finishes, a "problem" sensor for errors, and optional phase sensors (for example
  spinning) for automations.
- Optional starting, pausing and resuming from the Home app, accepted by LG after Remote Start
  is pressed on the machine.
- Two-drum machines (wash combos) and WashTower units, experimental until confirmed.
- `lg-thinq-diagnostics`: saves what LG reports about each appliance, with IDs removed, to attach
  to an issue for adding new appliances.
