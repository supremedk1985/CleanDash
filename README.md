<img src="admin/cleandash.svg" width="64" alt="CleanDash logo">

# CleanDash for ioBroker

**A clean, ready-made dashboard for wall tablets.** Pick your datapoints in the ioBroker admin, open the page on a
tablet, done. No widgets to draw, no CSS to write: CleanDash looks tidy out of the box, in light and dark.

> **Status: early version (0.6.1).** [German quick guide](docs/de/README.md). All tiles below work; not yet in the ioBroker repository. Feedback welcome.

![CleanDash on a tablet (demo house, made-up values, German interface)](docs/screenshot-dark.png)

| Light | A room | Notices | Move mode |
|---|---|---|---|
| ![Light theme](docs/screenshot-light.png) | ![Room with lamps and shutters](docs/screenshot-room.png) | ![Notices over the page](docs/screenshot-notices.png) | ![Move mode](docs/screenshot-move.png) |

## What it does

Every tile appears only when it is set up in the instance settings. Nothing about your house is written into the code:
devices, instances and addresses all come from the settings.

| Tile | Source | What you see and can do |
|---|---|---|
| **Rooms by floor** | any datapoints | Temperature, setpoint, humidity, heating, window, shutters, the room's lights with one switch. Tap a room for every lamp with dimmer, shutters with slider, setpoint in 0.5 ° steps, and — where the history adapter records the room — the course of temperature and humidity over a day, a week or a month. Lamps made of several devices switch together |
| **Energy** | any datapoints | Solar, battery, house, grid as rings in traffic-light colours, today's totals, money saved. Optional history (day/week/month/year) from files, see [docs/energy-history.md](docs/energy-history.md) |
| **Weather** | openweathermap adapter (+ optional Open-Meteo) | Today, tomorrow, the day after, a rain and temperature timeline per hour, details for the week |
| **Waste collection** | trashschedule adapter | The next two bins in the colours set up there; tap for a calendar of all collections of the coming weeks (as far ahead as the ical adapter behind it looks) |
| **Dishwasher** | homeconnect adapter | Program, time left, end time, progress; afterwards “dishes are clean” until the door is opened; low salt or rinse aid. Tap for the last run, the door, and the programs compared: how long each takes and when it would be done if started now. The runs of the last 30 days need the history adapter logging `status.BSH_Common_Status_OperationState` and `programs.active.BSH_Common_Root_ActiveProgram` |
| **Shopping lists** | bring adapter | Tap an item to take it off, add items with suggestions |
| **Robot mower** | navimow adapter | Map with dock and live position, start, pause, resume, send home |
| **Robot vacuum** | roborock adapter | State, battery, area, station (water tanks, dust bag, filter), start and dock |
| **3D printer** | octoprint adapter | Camera picture (optional), job, progress, time left and the time it will be done; afterwards since when it is done and whether it has cooled down. Tap for the large picture, the times and the temperatures of nozzle and bed against their targets |
| **Fuel prices** | tankerkoenig adapter | The cheapest E10 and diesel with the last change and today's low; tap for all your stations: price, opening hours, where the price stands between today's low and high, and what 50 litres cost now and at the low. The course over a week or four and the hour that is usually cheapest need the history adapter logging `stations.<n>.<fuel>.feed` |
| **Dehumidifier** | sonoff adapter (Tasmota plug) | On/off, power, energy today; the 24-hour and 7-day history needs the history adapter logging `POWER` and `ENERGY_Power` |
| **Kitchen timers** | alexa2 adapter | Every running timer of the Echo devices you pick, with a countdown large enough to read from across the room, its name and the time it ends — the tile appears only while a timer runs. Display only: timers are set and stopped by voice |
| **Vehicles** | JSON file | Where your vehicles are, in words: at home, in or near a place, driving or parked and since when ([format](#data-formats)); tap a vehicle for its trips of the last weeks with the route on a map, distances, stops and the tracker |
| **Call button** | any boolean datapoint | One big button that sets it to `true` (for example a doorbell for the kids' rooms) |
| **Documents in the inbox** | any number datapoint | The count, for example from a Paperless script |
| **Internet speed** | JSON file | Download, upload, ping from a measuring script of your own, rated against your own average ([format](#data-formats)); tap for the history with axes, the ping in its own chart, the means per time of day and every measurement |
| **Fireplace** | a folder with datapoints | Pixel campfire that burns as strongly as the stove, flue temperature, “add wood” — the tile appears only while the fire burns ([format](#data-formats)) |
| **Second robot via script** | a folder with three datapoints | For robots the adapter cannot read: a script of your own writes the state, CleanDash reminds you to start the self-cleaning ([format](#data-formats)) |
| **Fundus** | own server (address) | Search the parts box of [Fundus](https://github.com/supremedk1985/Fundus), a self-hosted app by the author; only if you run it |
| **MachIchGleich** | own server (address) | Tasks from the author's private task app; it is not published, so leave this empty |

**Notices** that need attention lie over the page on the left; the tiles do not move. Each can be snoozed for five
minutes, and those that are a task can be marked done (it comes back next time the cause appears):
bin day today or tomorrow, a window open while the heating runs, clean dishes waiting in the dishwasher, salt or rinse aid running out, the
dishwasher paused or with an error,
the mower stuck or lifted, the vacuum station needing water, emptying or a filter.

**Arrange the tiles per device:** in the tile *Info & diagnostics*, *Start move mode*. Drag a tile by its handle to
another place or column, or hide it with the eye; *Done* saves the order in this browser, so the kitchen tablet and a
phone can each have their own. *Reset* brings back the default order.

Also: **asks before switching** (always or only for several devices at once), **light and dark** by sunrise and
sunset at the location from the ioBroker system settings, **English and German** for rooms, energy, waste, dishwasher,
fuel, 3D printer, internet speed, vehicles, timers, fireplace, notices and move mode (the weather details and the other
tiles are German for now), and **your login, your rights**: the page connects through the ioBroker
web adapter, so its authentication and user permissions apply. No cloud, nothing leaves your network except the
optional Open-Meteo forecast.

## Installation

Until CleanDash is in the ioBroker repository, install it from GitHub: in the admin, *Adapters* → the GitHub icon →
*Custom* → `https://github.com/supremedk1985/CleanDash`. Then add an instance.

Requirements: ioBroker with js-controller 6 or newer, admin 7, and the **web** adapter.

## Setup

Open the instance settings:

| Tab | One row per … | Notes |
|---|---|---|
| **General** | – | Title, when to ask before switching, light/dark |
| **Rooms** | room | Name, floor, and any of: temperature, setpoint, humidity, heating (valve or on/off), window. Leave out what the room does not have. Window value: contact (`true` = open), handle (`0` closed, `1` tilted, `2` open) or text (`OPEN`, `TILTED`, `CLOSED`). *History from* only when another device is recorded than the one shown, for example with Homematic IP the wall thermostat instead of the room group: any datapoint of that device |
| **Lights** | device | Name, room, on/off datapoint, optionally brightness (with its maximum, for example `255` for WLED) and reachable. Rows with the same name and room become one lamp. A room that is not in the room list shows the lamp under *More lights* |
| **Shutters** | shutter | Room, name, position datapoint, value range and whether the highest value or 0 means fully closed |
| **Weather, waste, dishwasher** | – | The openweathermap and trashschedule instance, the Home Connect device |
| **Energy** | – | Any of: solar, consumption, grid import and export (W), battery level (%), charging and discharging (W), today's kWh |
| **Shopping lists** | Bring! list | Name and the list's `content` datapoint |
| **More tiles** | – | Pick the device or instance for mower, vacuum, printer, fuel, dehumidifier, call button, inbox count, speed test. Leave a field empty and the tile stays away |

Then open `http://<ioBroker>:<web port>/cleandash/index.html` (port of the web adapter, 8082 by default; the link is
also on the instance in the admin). A second instance is opened with `?instance=1`.

## Data formats

**Internet speed:** a JSON file your measuring script writes somewhere the tablet can fetch it (for example the web
adapter's folder or any web server). Speeds in Mbit/s, ping and jitter in ms, times as ISO strings:

```json
{
  "ok": true,
  "stand": "2026-11-02T07:30:00",
  "runter": 95.4, "hoch": 38.2, "ping": 11, "jitter": 2.1, "server": "Frankfurt",
  "mittel_runter": 92.0,
  "verlauf": [{ "wann": "2026-11-01T20:40:00", "runter": 90.1, "hoch": 37.5, "ping": 12 }]
}
```

Only `runter`, `hoch` and `ping` are required. With `mittel_runter` (your average) the tile turns yellow below 70 % and
red below 40 % of it; `verlauf` draws the small bars; `"ok": false` marks a failed measurement. The tile draws the last twelve entries of
`verlauf`, the window behind it all of them: a script that keeps a month of measurements gets a month of history.

**Second robot via script:** a folder (for example `0_userdata.0.mop`) with three datapoints your script keeps up to
date:

| Datapoint | Value |
|---|---|
| `hinweis` | `"bereit"` when the battery is full enough and the self-cleaning has not run, otherwise `"wartet"` or `""` |
| `akku` | battery in percent |
| `lebenszeichen` | time of the robot's last answer in ms (`Date.now()`); older than 15 minutes and CleanDash stays quiet |

While `hinweis` is `"bereit"`, a notice asks to start the self-cleaning. Set the robot's name for the notice in the
settings.

**Fireplace:** a folder (for example `0_userdata.0.fireplace`) filled by a device or script that watches the stove —
for example a thermocouple in the flue pipe:

| Datapoint | Value |
|---|---|
| `zustand` | `"brennt"` (burning), `"nachlegen"` (add wood) or `"kalt"` (cold) — the tile shows only for the first two |
| `erreichbar` | `true` while the device answers; `false` hides the tile |
| `temperatur` | flue temperature in °C |
| `kraft` | fire strength 0–1 for the picture (0.25 = where it asks for wood, 1 = the peak of this burn) |
| `hoechst`, `schwelle` | peak of this burn and the temperature below which it asks for wood (optional) |
| `modul` | temperature at the sensor itself (optional) |

**Vehicles:** a JSON file a script of your own writes every few minutes, for example from a Traccar server, somewhere
the tablet can fetch it. It needs no coordinates: the script decides what “at home” is and which place is nearest, the
tile only puts it into words. Times as ISO strings:

```json
{
  "stand": "2026-12-08T16:07:38+01:00",
  "fahrzeuge": [
    { "name": "Car", "art": "auto", "wann": "2026-12-08T16:07:01+01:00", "faehrt": true, "kmh": 62,
      "zuhause": false, "ort": "Lakeside", "ortKm": 3.4, "km": 12 },
    { "name": "Camper", "art": "wohnmobil", "wann": "2026-12-04T18:15:40+01:00", "faehrt": false,
      "seit": "2026-12-04T18:14:50+01:00", "zuhause": true }
  ]
}
```

| Field | Value |
|---|---|
| `stand` | when the file was written; older than 15 minutes and the tile says that its data is old |
| `name` | required; everything else is optional |
| `art` | `auto`, `wohnmobil`, `rad`, `motorrad` or `anhaenger` (also `car`, `camper`, `bike`, `motorbike`, `trailer`) — picks the icon |
| `wann` | time of the last position |
| `faehrt`, `kmh` | `true` while it moves, with the speed |
| `seit` | parked at this place since |
| `verloren` | `true` when it was last seen driving and has not reported since |
| `zuhause` | `true` / `false`; shown as “at home” in green |
| `ort`, `ortKm`, `land` | nearest place, distance to its centre in km (up to 2.5 km reads “in”, beyond “near”), country code when abroad |
| `km` | distance from home |
| `akku` | battery of the tracker in percent; mentioned below 20 |
| `details` | optional: address of the detail file of this vehicle (relative to this file); with it, a tap on the line opens the trip window |

A tracker that only reports while driving is silent for days when parked — that is normal, so the tile does not warn
about an old `wann`, only about an old file.

**Trip window:** with `details`, a tap on a vehicle opens its trips: newest first, grouped by day, with the stops in
between and how long they were; a tap on a trip shows its route on the map, a tap on a stop shows where it was. Above
the list: kilometres this week, this month and in the whole period, and the state of the tracker. Unlike the vehicles
file this one **does contain coordinates** (the route), so keep it where only your own network can fetch it. The map
pictures come from OpenStreetMap by default — the tablet then loads the pictures of the shown area from there. The
setting “Vehicles: map for the trip window” takes `off` (no map, only the shape of the route on a plain background) or a
tile server of your own (`https://…/{z}/{x}/{y}.png`). The file is fetched when the window opens, not on a timer.

```json
{
  "stand": "2026-12-08T16:07:38+01:00",
  "tage": 30,
  "summen": { "woche": 42.3, "monat": 193.3, "tage": 478.4, "fahrten": 23 },
  "tracker": { "wann": "2026-12-08T16:07:01+01:00", "akku": 100, "spannung": 4.21, "empfang": -85, "satelliten": 9 },
  "position": [47.68, 9.97],
  "fahrten": [
    { "ab": "2026-12-08T15:53:10+01:00", "an": "2026-12-08T16:07:01+01:00", "laeuft": true,
      "von": { "zuhause": true }, "nach": { "zuhause": false, "ort": "Lakeside", "ortKm": 3.4 },
      "km": 12.1, "kmhMax": 88, "kmhSchnitt": 54, "route": [[47.62, 10.05], [47.65, 10.01], [47.68, 9.97]] }
  ]
}
```

| Field | Value |
|---|---|
| `tage` | how far back the trips go, in days (for the headings; default 30) |
| `summen` | km this week (`woche`), this month (`monat`), in the whole period (`tage`), and the number of trips (`fahrten`) |
| `tracker` | last position (`wann`), battery in percent (`akku`) and volts (`spannung`), mobile signal in dBm (`empfang`), satellites |
| `position` | where the vehicle is now, `[latitude, longitude]` — shown when there is no trip |
| `fahrten` | the trips, any order: start and end time (`ab`, `an`), `laeuft` while still driving, start and end place (`von`, `nach`, same fields as the vehicle: `zuhause`, `ort`, `ortKm`, `land`), `km`, top and average speed, `route` as `[latitude, longitude]` pairs |
| `ohneAnfang` | in a trip: the tracker woke only on the way, the first this-many km are a straight line; drawn dashed |

The stops are not in the file: the window puts them between the trips (from one arrival to the next departure), and the
one on top is where the vehicle stands now.

## Inside a kiosk app or a wall frame

A host around the page can ask whether the dashboard has something to say right now: while a kitchen timer runs or a
notice lies over the page, `<html>` carries `data-attention="timers"`, `"notices"` or `"timers notices"`; otherwise the
attribute is absent. A photo frame that takes over while the room is empty can use it to leave the dashboard alone as
long as a timer runs.

The other way round, the host can tell the page how light the room is: `data-room-light="dim"` or `"bright"` on
`<html>`, followed by a `roomlight` event on `window`. With the theme “From the kiosk app (room light)” the page is dark
in a dim room and light in a bright one; as long as no host says anything, it works like “Automatic” (sunrise and
sunset). “Automatic” itself ignores the attribute.

## Try it without ioBroker

```sh
npm install
npm run dev        # opens the demo house with made-up values
```

`index.html?demo` shows the demo house inside ioBroker as well.

## Development

```sh
npm test           # unit tests (vitest)
npm run build      # type check and build into www/
npm pack           # adapter package for a test installation
```

The page lives in `src-www/` (Vue 3, Vite, TypeScript, no UI framework). Everything a tile shows comes from the
instance configuration; no datapoint, instance number or address is written into the code. Values from the rooms and
energy arrive live over the socket; the other tiles ask every 5 seconds (or 90 seconds for slow things like fuel prices). Raw values are interpreted in
`src-www/lib/values.ts`, which is where adapter quirks belong, each with a test.

## Roadmap

1. Rooms and lights ✔
2. Weather, energy, waste collection, dishwasher, shopping list ✔
3. Tiles for well-known adapters (robot mower, vacuum, Bring!, speed test, OctoPrint, fuel, dehumidifier) ✔
4. English texts for all tiles
5. Speed test measured by the adapter itself, rated against your own average

## Changelog
<!--
	Placeholder for the next version (at the beginning of the line):
	### **WORK IN PROGRESS**
-->

### 0.6.1 (2026-12-24)
- Dishwasher notices: “dishes are clean” over the page from the end of a run until the door is opened, and “refill salt”
  or “refill rinse aid” when the machine reports it. The old notice hung on the state “finished”, which lasts only a
  minute before the machine switches itself off, so hardly anybody ever saw it

### 0.6.0 (2026-12-24)
- Waste collection: a tap opens a calendar with every collection of the coming weeks and, per bin, the next two dates; a
  tap on a bin shows only its days
- Dishwasher: “dishes are clean, not unloaded yet” after a run until the door is opened (the machine itself only says
  “ready” by then), the running program, low salt and rinse aid; a tap opens the last run, the door, the programs
  compared with the time each would be done, and the recorded runs. Finished, paused, fault and delayed start now have
  words of their own instead of “off / no status”
- Fuel prices: today's low with its time on the tile; a tap opens all stations with today's range, opening hours and the
  price of a tank, and — once the history adapter records the prices — their course and the usually cheapest hour
- 3D printer: the time a print will be done; after it since when it is done and whether nozzle and bed have cooled down;
  paused, fault and “no connection to the printer” in words; a tap opens the large camera picture with times and
  temperatures
- Internet speed: a tap opens the history of download and upload against the usual speed, the ping, the means per time of
  day and the single measurements
- Rooms: a tap on the temperature in the room window shows its course against the setpoint, the humidity, and the lowest,
  highest and mean value over a day, a week or a month (history adapter); new column *History from* in the room settings
- Energy, dehumidifier and fireplace history: when switching quickly between periods, the slower answer to the earlier
  choice no longer replaces the later one, nor does its error; the dehumidifier chart uses the dark colours in the dark theme
- Escape closes every window (it did so only after a click inside the window); the windows of rooms, fireplace and
  dehumidifier close by themselves after three idle minutes like all others

### 0.5.3 (2026-12-15)
- Vehicles: tap a vehicle for its trips of the last weeks — route on a map (OpenStreetMap, or `off`, or a tile server of
  your own), times, distances, top and average speed, the stops in between, km this week and month, and the tracker
  (battery, signal, last report); format of the detail file in the README

### 0.5.2 (2026-12-09)
- New theme “From the kiosk app (room light)”: a kiosk app around the page reports the room light
  (`data-room-light="dim"` or `"bright"` on `<html>`) and the page turns dark or light accordingly; without such an app
  it works like “Automatic”, which stays as it was

### 0.5.1 (2026-12-08)
- `data-attention` on `<html>` tells a kiosk app around the page that a timer runs or a notice is shown

### 0.5.0 (2026-12-08)
- Kitchen timers: the running timers of your Echo devices (alexa2 adapter) with a large countdown; the tile appears
  only while a timer runs and sits at the top of the right column
- Vehicles: says in words where your vehicles are, from a JSON file of a script of your own (no coordinates needed); a tap opens the trips with the route on a map
- Weather and fuel prices use the reader's number format (3,3° and 2,01 € in German); the rain total of a day is
  rounded (it could read 8.409999999999998 mm)

### 0.4.2 (2026-12-06)
- After a lost connection (Wi-Fi gone, web adapter restarted) all values are read again. Before, a value that changed
  in between stayed wrong until its next change, e.g. a lamp switched on during a restart kept showing “off”.

### 0.4.1 (2026-12-05)
- Fireplace tile: pixel campfire, flue temperature and “add wood”, only while the fire burns; analysis with the history
  over several periods
- Notice when a room's air is too dry (setting humidityMin)

### 0.4.0 (2026-11-02)
- All tiles of the author's kitchen dashboard as configurable tiles
- Arrange and hide tiles per device (move mode)
- Notices as cards that can be snoozed or marked done

### 0.3.0
- Energy rings and history, weather timelines, bin ticker

### 0.2.0
- Weather, energy, waste collection, dishwasher and shopping list

### 0.1.0
- First draft: rooms and lights

## License

MIT License, see [LICENSE](LICENSE).

Copyright (c) 2026 Daniel Korte <korte.daniel@outlook.de>

Icons: [Material Design Icons](https://pictogrammers.com/library/mdi/) (Apache 2.0).
