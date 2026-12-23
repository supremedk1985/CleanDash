/**
 * A made-up house for development, screenshots and the demo. No real device, no real home.
 */
import type { RawConfig } from "./config";
import { DEMO_CAMERA, DEMO_FUEL_TIMES, demoFuel, demoPrinter, demoSpeed, demoTileHistory, isDemoRoom } from "./demoTiles";

const d = (s: string) => `0_userdata.0.demo.${s}`;

const json = (x: unknown) => "data:application/json," + encodeURIComponent(JSON.stringify(x));

/** An invented road between two invented places (somewhere in the Alpine foothills), for the trip window of the demo. */
function demoRoute(from: [number, number], to: [number, number], bend: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const f = i / 24;
    const lat = from[0] + (to[0] - from[0]) * f + Math.sin(f * Math.PI) * bend;
    const lon = from[1] + (to[1] - from[1]) * f + Math.sin(f * Math.PI * 3) * bend * 0.3;
    out.push([Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5]);
  }
  return out;
}

/** The detail file of a demo vehicle: one trip running now (car) or a weekend trip a while ago (camper). */
function demoDetails(german: boolean, car: boolean): string {
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
  const H = 3_600_000;
  const home: [number, number] = [47.62, 10.05], lake: [number, number] = [47.71, 9.93], hill: [number, number] = [47.55, 10.21];
  const lakeName = german ? "Seedorf" : "Lakeside", hillName = german ? "Bergheim" : "Hilltown";
  const trips = car
    ? [
      { ab: ago(14 * 60_000), an: ago(40_000), von: { zuhause: true }, nach: { zuhause: false, ort: lakeName, ortKm: 3.4 }, km: 12.1, kmhMax: 88, kmhSchnitt: 54, laeuft: true, route: demoRoute(home, [47.68, 9.97], 0.01) },
      { ab: ago(20 * H), an: ago(19.6 * H), von: { zuhause: false, ort: hillName, ortKm: 0.6 }, nach: { zuhause: true }, km: 19.8, kmhMax: 97, kmhSchnitt: 51, route: demoRoute(hill, home, -0.012) },
      { ab: ago(23 * H), an: ago(22.6 * H), von: { zuhause: true }, nach: { zuhause: false, ort: hillName, ortKm: 0.6 }, km: 19.6, kmhMax: 101, kmhSchnitt: 52, route: demoRoute(home, hill, 0.012) },
      { ab: ago(50 * H), an: ago(49.7 * H), von: { zuhause: false, ort: lakeName, ortKm: 0.3 }, nach: { zuhause: true }, km: 15.2, kmhMax: 79, kmhSchnitt: 49, route: demoRoute(lake, home, 0.008) },
      { ab: ago(53 * H), an: ago(52.7 * H), von: { zuhause: true }, nach: { zuhause: false, ort: lakeName, ortKm: 0.3 }, km: 15.0, kmhMax: 82, kmhSchnitt: 50, route: demoRoute(home, lake, -0.008) },
    ]
    : [
      { ab: ago(27 * H), an: ago(26 * H), von: { zuhause: false, ort: lakeName, ortKm: 0.9 }, nach: { zuhause: true }, km: 41.5, kmhMax: 96, kmhSchnitt: 42, route: demoRoute(lake, home, 0.03) },
      { ab: ago(75 * H), an: ago(74 * H), von: { zuhause: true }, nach: { zuhause: false, ort: lakeName, ortKm: 0.9 }, km: 40.9, kmhMax: 94, kmhSchnitt: 41, route: demoRoute(home, lake, -0.03) },
    ];
  const km = trips.reduce((s, x) => s + x.km, 0);
  return json({
    stand: ago(0), name: car ? "Car" : "Camper", tage: 30,
    summen: { woche: Math.round(km * 10) / 10, monat: Math.round(km * 10) / 10 + 120, tage: Math.round(km * 10) / 10 + 310, fahrten: trips.length + 9 },
    tracker: { wann: ago(car ? 40_000 : 20 * 60_000), online: true, akku: car ? 100 : 64, spannung: car ? 4.21 : 3.86, empfang: car ? -71 : -88, satelliten: car ? 11 : 8, genauigkeit: 5 },
    position: car ? [47.68, 9.97] : home,
    fahrten: trips,
  });
}

/** A data: address instead of a file, so the demo needs no server (the format is the one in the README). */
function demoVehicles(german: boolean): string {
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
  return json({
    stand: ago(0),
    fahrzeuge: [
      { name: german ? "Auto" : "Car", art: "auto", wann: ago(40_000), faehrt: true, kmh: 62, zuhause: false, ort: german ? "Seedorf" : "Lakeside", ortKm: 3.4, km: 12, details: demoDetails(german, true) },
      { name: german ? "Wohnmobil" : "Camper", art: "wohnmobil", wann: ago(26 * 3_600_000), faehrt: false, seit: ago(26 * 3_600_000), zuhause: true, details: demoDetails(german, false) },
    ],
  });
}

export const DEMO_CONFIG: RawConfig = {
  title: "",
  weatherInstance: "openweathermap.0",
  weatherHourly: true,
  energySavings: d("e.saved"),
  energyTotal: d("e.total"),
  energyTitle: "",
  trashInstance: "trashschedule.0",
  dishwasherDevice: "homeconnect.0.DEMO",
  fuelInstance: "tankerkoenig.0",
  printerInstance: "octoprint.0",
  printerWebcamUrl: DEMO_CAMERA,
  speedtestUrl: demoSpeed(),
  stovePrefix: d("stove"),
  timerDevices: [{ name: "Kitchen", device: "alexa2.0.Echo-Devices.DEMO" }],
  vehiclesUrl: demoVehicles(false),
  energySolar: d("e.solar"),
  energyConsumption: d("e.home"),
  energyGridImport: d("e.gridIn"),
  energyGridExport: d("e.gridOut"),
  energyBatteryLevel: d("e.soc"),
  energyBatteryCharge: d("e.charge"),
  energyBatteryDischarge: d("e.discharge"),
  energySolarToday: d("e.solarToday"),
  energyConsumptionToday: d("e.homeToday"),
  energyGridToday: d("e.gridToday"),
  shoppingLists: [{ name: "Groceries", content: "bring.0.demo-list.content" }],
  confirmWrites: "all",
  theme: "auto",
  rooms: [
    { name: "Living room", floor: "Ground floor", temperature: d("living.temp"), setpoint: d("living.set"), humidity: d("living.hum"), heating: d("living.valve"), window: d("living.window") },
    { name: "Kitchen", floor: "Ground floor", temperature: d("kitchen.temp"), setpoint: d("kitchen.set"), humidity: d("kitchen.hum"), heating: d("kitchen.valve"), window: d("kitchen.window"), windowMode: "handle" },
    { name: "Office", floor: "Ground floor", temperature: d("office.temp"), setpoint: d("office.set") },
    { name: "Utility", floor: "Ground floor" },
    { name: "Bedroom", floor: "Upstairs", temperature: d("bed.temp"), setpoint: d("bed.set"), humidity: d("bed.hum"), window: d("bed.window"), windowMode: "text" },
    { name: "Kids", floor: "Upstairs", temperature: d("kids.temp"), setpoint: d("kids.set"), heating: d("kids.valve") },
    { name: "Bathroom", floor: "Upstairs", temperature: d("bath.temp"), setpoint: d("bath.set"), humidity: d("bath.hum") },
  ],
  lights: [
    { name: "Floor lamp", room: "Living room", on: d("l.floor.on"), level: d("l.floor.level") },
    { name: "Ceiling", room: "Living room", on: d("l.ceiling.on") },
    { name: "LED strips", room: "Living room", on: d("l.strip1.on"), level: d("l.strip1.bri"), levelMax: 255 },
    { name: "LED strips", room: "Living room", on: d("l.strip2.on"), level: d("l.strip2.bri"), levelMax: 255 },
    { name: "Table", room: "Kitchen", on: d("l.table.on"), level: d("l.table.level") },
    { name: "Ceiling", room: "Bedroom", on: d("l.bed.on"), level: d("l.bed.level") },
    { name: "Night light", room: "Kids", on: d("l.kids.on"), level: d("l.kids.level"), reachable: d("l.kids.reach") },
    { name: "Porch", room: "Outside", on: d("l.porch.on") },
    { name: "Garden", room: "Outside", on: d("l.garden.on") },
  ],
  shutters: [
    { room: "Living room", name: "Terrace door", position: d("s.living1") },
    { room: "Living room", name: "Window", position: d("s.living2") },
    { room: "Bedroom", position: d("s.bed"), max: 100, closedAt: "min" },
  ],
};

/** A forecast that starts at the coming full hour, so the demo always looks current. */
function demoWeather(): Record<string, unknown> {
  const f = "openweathermap.0.forecast";
  const now = new Date();
  now.setMinutes(0, 0, 0);
  const hour = now.getTime() + 3_600_000;
  const day0 = new Date(now);
  day0.setHours(12);
  const icons = ["02d", "10d", "01d", "03d", "09d", "01d"];
  const v: Record<string, unknown> = {
    [`${f}.current.temperature`]: 13.4, [`${f}.current.state`]: "Few clouds", [`${f}.current.icon`]: "https://openweathermap.org/img/w/02d.png",
    [`${f}.current.windSpeed`]: 4.2, [`${f}.current.windGust`]: 9.1, [`${f}.current.pressure`]: 1018, [`${f}.current.humidity`]: 71,
    [`${f}.current.sunrise`]: new Date(now).setHours(7, 12), [`${f}.current.sunset`]: new Date(now).setHours(17, 4),
  };
  icons.forEach((icon, i) => {
    Object.assign(v, {
      [`${f}.day${i}.date`]: day0.getTime() + i * 86_400_000, [`${f}.day${i}.temperatureMax`]: [14, 11, 16, 15, 10, 17][i],
      [`${f}.day${i}.temperatureMin`]: [6, 7, 5, 8, 6, 9][i], [`${f}.day${i}.precipitation`]: [0, 4.2, 0, 0.3, 7.5, 0][i],
      [`${f}.day${i}.icon`]: `https://openweathermap.org/img/w/${icon}.png`,
      [`${f}.day${i}.state`]: ["Few clouds", "Light rain", "Clear sky", "Scattered clouds", "Showers", "Clear sky"][i],
      [`${f}.day${i}.windSpeed`]: [3, 5, 2, 4, 7, 2][i],
    });
  });
  for (let i = 0; i < 8; i++) {
    Object.assign(v, {
      [`${f}.period${i}.date`]: hour + i * 3 * 3_600_000, [`${f}.period${i}.temperatureMax`]: [13, 14, 12, 9, 7, 6, 8, 11][i],
      [`${f}.period${i}.precipitation`]: [0, 0, 0.4, 1.2, 0, 0, 0, 0][i],
      [`${f}.period${i}.icon`]: `https://openweathermap.org/img/w/${["02", "03", "10", "10", "04", "01", "02", "02"][i]}${(() => { const h = new Date(hour + i * 3 * 3_600_000).getHours(); return h >= 7 && h < 18 ? "d" : "n"; })()}.png`,
    });
  }
  return v;
}

const bin = (name: string, color: string) => ({ name, match: name, exactmatch: true, color });
export const DEMO_NATIVE: Record<string, unknown> = {
  "system.adapter.trashschedule.0": {
    source: "ical", ical: "ical.0", skipsamedayathour: 18,
    trashtypes: [bin("Recycling", "#d6b51e"), bin("Paper", "#2f6fd6"), bin("Residual", "#5b5b5b"), bin("Organic", "#3f9b4b")],
  },
};

/** The event table of a waste calendar as the ical adapter writes it: whole days, `_date` = local midnight. */
function demoBins(): string {
  const now = new Date();
  const on = (days: number, event: string) => ({ event, _date: new Date(now.getFullYear(), now.getMonth(), now.getDate() + days).toISOString(), _allDay: true });
  return JSON.stringify([
    on(1, "Recycling"), on(6, "Paper"), on(6, "Residual"), on(8, "Organic"), on(15, "Recycling"), on(20, "Residual"), on(22, "Organic"),
    on(29, "Recycling"), on(34, "Paper"), on(34, "Residual"), on(36, "Organic"), on(3, "Something else in the same calendar"),
  ]);
}

// --- the dishwasher: a quick program that started a good hour ago, and an evening run on most days before
const DW = "homeconnect.0.DEMO";
/** key → English and German name, duration in seconds, the machine's estimate for power and water in percent */
const DEMO_PROGRAMS: Record<string, [string, string, number, number, number]> = {
  Eco50: ["Eco 50°", "Eco 50°", 16800, 45, 40], Auto2: ["Auto 45–65°", "Auto 45–65°", 9600, 60, 52],
  Quick60: ["Quick 60°", "Schnell 60°", 7500, 74, 55], PreRinse: ["Pre-rinse", "Vorspülen", 900, 5, 20],
};
function demoPrograms(): Record<string, unknown> {
  return Object.fromEntries(Object.entries(DEMO_PROGRAMS).flatMap(([key, [, , seconds, energy, water]]) => {
    const p = `${DW}.programs.selected.options.${key}.BSH_Common_Option_`;
    return [[`${p}RemainingProgramTime`, seconds], [`${p}EnergyForecast`, energy], [`${p}WaterForecast`, water]];
  }));
}
/** Recorded operating states and programs of the demo dishwasher. */
function demoDishwasher(id: string, from: number, to: number): [unknown, number][] | null {
  const state = id === `${DW}.status.BSH_Common_Status_OperationState`;
  if (!state && id !== `${DW}.programs.active.BSH_Common_Root_ActiveProgram`) return null;
  const out: [unknown, number][] = [];
  const today = new Date();
  for (let back = 30; back >= 1; back--) {
    if (back % 4 === 3) continue;
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back, back % 7 === 2 ? 13 : 20, (back * 17) % 50).getTime();
    const key = back % 5 === 1 ? "Auto2" : back % 7 === 2 ? "Quick60" : "Eco50";
    const end = start + DEMO_PROGRAMS[key][2] * 1000;
    if (start < from || end > to) continue;
    if (state) out.push(["BSH.Common.EnumType.OperationState.Run", start], ["BSH.Common.EnumType.OperationState.Finished", end], ["BSH.Common.EnumType.OperationState.Ready", end + 60_000]);
    else out.push([`Dishcare.Dishwasher.Program.${key}`, start]);
  }
  return out;
}

/** When a value was last written and last changed, for those whose time says something ([ts, lc]); otherwise an hour ago. */
export function demoTimes(id: string): [number, number] {
  return DEMO_TIMES[id] ?? DEMO_FUEL_TIMES[id] ?? [Date.now() - 3_600_000, Date.now() - 3_600_000];
}
const DEMO_TIMES: Record<string, [number, number]> = {
  "octoprint.0.printjob.progress.printtimeLeft": [Date.now(), Date.now()],
  [`${DW}.programs.active.BSH_Common_Root_ActiveProgram`]: [Date.now() - 78 * 60_000, Date.now() - 78 * 60_000],
  [`${DW}.programs.active.options.BSH_Common_Option_RemainingProgramTime`]: [Date.now(), Date.now()],
  [`${DW}.status.BSH_Common_Status_OperationState`]: [Date.now() - 78 * 60_000, Date.now() - 78 * 60_000],
  [`${DW}.status.BSH_Common_Status_DoorState`]: [Date.now() - 80 * 60_000, Date.now() - 80 * 60_000],
};

/** The `common` part of a demo object: the program names of the dishwasher, and which rooms are recorded. */
export function demoCommon(id: string, lang: string): unknown {
  if (isDemoRoom(id)) return { custom: { "history.0": { enabled: true } } };
  if (id !== `${DW}.programs.active.BSH_Common_Root_ActiveProgram`) return null;
  return { states: Object.fromEntries(Object.entries(DEMO_PROGRAMS).map(([key, [en, de]]) => [`Dishcare.Dishwasher.Program.${key}`, lang === "de" ? de : en])) };
}

/** Recorded values made up for the demo; null = nothing special for this datapoint. */
export function demoHistory(id: string, from: number, to: number): [unknown, number][] | null {
  return demoKaminReihe(id, from, to) ?? demoDishwasher(id, from, to) ?? demoTileHistory(id, from, to);
}

/** Eckwerte des erfundenen Demo-Kamins (siehe demoKaminTemp). */
export const DEMO_STOVE = { aus: 20, peak: 236, schwelle: 168 };

export const DEMO_VALUES: Record<string, unknown> = {
  ...demoWeather(),
  [d("e.solar")]: 1240, [d("e.home")]: 410, [d("e.gridIn")]: 0, [d("e.gridOut")]: 230, [d("e.soc")]: 64, [d("e.charge")]: 600, [d("e.discharge")]: 0,
  [d("e.saved")]: 412.5, [d("e.total")]: 1840.2, [d("e.solarToday")]: 6.4, [d("e.homeToday")]: 7.9, [d("e.gridToday")]: 2.1,
  "trashschedule.0.next.daysLeft": 1, "trashschedule.0.next.types": "Recycling",
  "trashschedule.0.nextAfter.daysLeft": 6, "trashschedule.0.nextAfter.types": "Paper, Residual",
  "ical.0.data.table": demoBins(),
  [`${DW}.status.BSH_Common_Status_OperationState`]: "BSH.Common.EnumType.OperationState.Run",
  [`${DW}.status.BSH_Common_Status_DoorState`]: "BSH.Common.EnumType.DoorState.Closed",
  [`${DW}.programs.active.BSH_Common_Root_ActiveProgram`]: "Dishcare.Dishwasher.Program.Quick60",
  [`${DW}.programs.active.options.BSH_Common_Option_ProgramProgress`]: 62,
  [`${DW}.programs.active.options.BSH_Common_Option_RemainingProgramTime`]: 2820,
  [`${DW}.events.Dishcare_Dishwasher_Event_SaltNearlyEmpty`]: "BSH.Common.EnumType.EventPresentState.Off",
  [`${DW}.events.Dishcare_Dishwasher_Event_RinseAidNearlyEmpty`]: "BSH.Common.EnumType.EventPresentState.Present",
  [`${DW}.general.connected`]: true,
  ...demoPrograms(),
  ...demoFuel(),
  ...demoPrinter(),
  "bring.0.demo-list.content": JSON.stringify([{ name: "Milk", specification: "2 litres" }, { name: "Bread" }, { name: "Apples" }, { name: "Coffee" }]),
  "bring.0.demo-list.recentContent": JSON.stringify([{ name: "Butter" }, { name: "Eggs" }, { name: "Cheese" }, { name: "Bananas" }]),
  [d("living.temp")]: 21.4, [d("living.set")]: 21, [d("living.hum")]: 46, [d("living.valve")]: 12, [d("living.window")]: false,
  [d("kitchen.temp")]: 22.1, [d("kitchen.set")]: 20.5, [d("kitchen.hum")]: 52, [d("kitchen.window")]: 1, [d("kitchen.valve")]: 30,
  [d("office.temp")]: 20.2, [d("office.set")]: 20,
  [d("bed.temp")]: 18.6, [d("bed.set")]: 18, [d("bed.hum")]: 55, [d("bed.window")]: "CLOSED",
  [d("kids.temp")]: 20.9, [d("kids.set")]: 21, [d("kids.valve")]: 0,
  [d("bath.temp")]: 23.0, [d("bath.set")]: 22.5, [d("bath.hum")]: 61,
  [d("l.floor.on")]: true, [d("l.floor.level")]: 60, [d("l.ceiling.on")]: false,
  [d("l.strip1.on")]: true, [d("l.strip1.bri")]: 128, [d("l.strip2.on")]: true, [d("l.strip2.bri")]: 128,
  [d("l.table.on")]: false, [d("l.table.level")]: 80,
  [d("l.bed.on")]: false, [d("l.bed.level")]: 40,
  [d("l.kids.on")]: true, [d("l.kids.level")]: 15, [d("l.kids.reach")]: true,
  [d("l.porch.on")]: true, [d("l.garden.on")]: false,
  [d("s.living1")]: 0, [d("s.living2")]: 40, [d("s.bed")]: 0,
  [d("stove.temperatur")]: Math.round(demoKaminTemp(Date.now()) * 10) / 10, [d("stove.zustand")]: demoKaminZustand(Date.now()),
  [d("stove.kraft")]: Math.max(0, Math.min(1, (demoKaminTemp(Date.now()) - DEMO_STOVE.aus) / (DEMO_STOVE.peak - DEMO_STOVE.aus))),
  [d("stove.hoechst")]: DEMO_STOVE.peak, [d("stove.schwelle")]: DEMO_STOVE.schwelle, [d("stove.modul")]: 19,
  [d("stove.erreichbar")]: true, [d("stove.meldung")]: "",
  // one kitchen timer with a good seven minutes left when the page opens
  "alexa2.0.Echo-Devices.DEMO.Timer.activeTimerList": JSON.stringify([{ id: "demo", label: "Pasta", triggerTime: Date.now() + 7.5 * 60_000, durationMillis: 11 * 60_000 }]),
  "alexa2.0.Echo-Devices.DEMO.Timer.triggered": false,
};

/**
 * Ein erfundener Kamin für die Demo: jeden Abend ab 18 Uhr ein Feuer über rund vier Stunden, an geraden Tagen zusätzlich
 * eines am Morgen. Die Temperatur steigt schnell auf die Spitze, fällt dann langsam; einmal je Feuer wird nachgelegt (ein
 * zweiter Buckel). So zeigt das Analyse-Popup echte Abbrände, ohne ein echtes Gerät. Eine reine Funktion der Zeit.
 */

/** Beginn (ms) des jüngsten Demo-Feuers bei oder vor `t`, oder null. */
function demoFeuerStart(t: number): number | null {
  const d = new Date(t);
  const kandidaten: number[] = [];
  // Ein gerade laufendes Feuer, damit die Kachel in der Demo immer sichtbar ist (es begann vor 40 Minuten).
  kandidaten.push(Date.now() - 40 * 60_000);
  for (let zurueck = 0; zurueck <= 1; zurueck++) {
    const tag = new Date(d.getFullYear(), d.getMonth(), d.getDate() - zurueck);
    kandidaten.push(new Date(tag.getFullYear(), tag.getMonth(), tag.getDate(), 18, 0, 0).getTime()); // Abendfeuer
    if (tag.getDate() % 2 === 0) kandidaten.push(new Date(tag.getFullYear(), tag.getMonth(), tag.getDate(), 8, 0, 0).getTime()); // Morgenfeuer
  }
  const vergangen = kandidaten.filter((s) => s <= t && t - s <= 5 * 3600_000).sort((a, b) => b - a);
  return vergangen[0] ?? null;
}

export function demoKaminTemp(t: number): number {
  const s = demoFeuerStart(t);
  const grund = DEMO_STOVE.aus + 2 * Math.sin(t / 7e6);
  if (s === null) return grund;
  const altMin = (t - s) / 60_000;
  // Anstieg in 25 min auf die Spitze, danach exponentieller Abfall
  const anstieg = DEMO_STOVE.aus + (DEMO_STOVE.peak - DEMO_STOVE.aus) * Math.min(1, altMin / 25);
  const abfall = DEMO_STOVE.aus + (DEMO_STOVE.peak - DEMO_STOVE.aus) * Math.exp(-(altMin - 25) / 95);
  let temp = altMin <= 25 ? anstieg : abfall;
  // Nachlegen: ein zweiter Buckel ab Minute 135 für 45 min
  if (altMin >= 135 && altMin <= 180) temp += 70 * Math.sin(((altMin - 135) / 45) * Math.PI);
  return Math.max(grund, temp);
}

export function demoKaminZustand(t: number): string {
  const temp = demoKaminTemp(t);
  if (temp < 60) return "kalt";
  const s = demoFeuerStart(t);
  const steigt = s !== null && (t - s) / 60_000 <= 25;
  return steigt || temp >= DEMO_STOVE.schwelle ? "brennt" : "nachlegen";
}

/** Verlauf des Demo-Kamins für die History-Antwort (Punkte [Wert, Zeit]). */
export function demoKaminReihe(id: string, from: number, to: number): [unknown, number][] | null {
  const feld = id.endsWith(".temperatur") ? "temperatur" : id.endsWith(".modul") ? "modul"
    : id.endsWith(".schwelle") ? "schwelle" : id.endsWith(".zustand") ? "zustand" : null;
  if (!feld) return null;
  const pts: [unknown, number][] = [];
  for (let t = from; t <= to; t += 15 * 60_000) {
    if (feld === "temperatur") pts.push([Math.round(demoKaminTemp(t) * 10) / 10, t]);
    else if (feld === "modul") pts.push([19 + Math.round(Math.sin(t / 5e6) * 2), t]);
    else if (feld === "schwelle") pts.push([DEMO_STOVE.schwelle, t]);
    else pts.push([demoKaminZustand(t), t]);
  }
  return pts;
}

const GERMAN: Record<string, string> = {
  "Living room": "Wohnzimmer", Kitchen: "Küche", Office: "Büro", Utility: "Hauswirtschaft", Bedroom: "Schlafzimmer",
  Kids: "Kinderzimmer", Bathroom: "Bad", "Ground floor": "Erdgeschoss", Upstairs: "Obergeschoss", Outside: "Außen",
  "Floor lamp": "Stehlampe", Ceiling: "Decke", "LED strips": "LED-Leisten", Table: "Esstisch", "Night light": "Nachtlicht",
  Porch: "Haustür", Garden: "Garten", "Terrace door": "Terrassentür", Window: "Fenster", Groceries: "Einkaufen",
};

/** The demo house in the viewer's language. */
export function demoConfig(lang: string): RawConfig {
  if (lang !== "de") return DEMO_CONFIG;
  const de = (s?: string) => (s ? GERMAN[s] ?? s : s);
  return {
    ...DEMO_CONFIG,
    rooms: DEMO_CONFIG.rooms!.map((r) => ({ ...r, name: de(r.name)!, floor: de(r.floor) })),
    lights: DEMO_CONFIG.lights!.map((l) => ({ ...l, name: de(l.name)!, room: de(l.room) })),
    shutters: DEMO_CONFIG.shutters!.map((x) => ({ ...x, room: de(x.room)!, name: de(x.name) })),
    shoppingLists: DEMO_CONFIG.shoppingLists!.map((l) => ({ ...l, name: de(l.name) })),
    timerDevices: DEMO_CONFIG.timerDevices!.map((x) => ({ ...x, name: de(x.name) })),
    vehiclesUrl: demoVehicles(true),
  };
}
