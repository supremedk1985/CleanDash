/**
 * Where the vehicles are — in words, not on a map.
 *
 * The data does NOT come from ioBroker but from a JSON file that a script of your own writes (vehiclesUrl), for
 * example from a Traccar server. Format in the README. The file needs no coordinates: the script decides what
 * "at home" is and which place is nearest, the tile only puts it into words.
 *
 *   { "stand": "2026-01-10T16:07:38+01:00",
 *     "fahrzeuge": [ { "name": "Camper", "art": "wohnmobil", "wann": "…", "faehrt": false, "seit": "…",
 *                      "zuhause": false, "ort": "Carnac", "ortKm": 0.4, "land": "FR", "km": 1180, "akku": 87 } ] }
 *
 * A tracker that only reports while driving is silent for days when parked — that is normal and no warning. What the
 * tile does warn about is the FILE getting old: then the script no longer runs and nothing here can be trusted.
 */
import { ref } from "vue";
import type { FeatureModule } from "./registry";
import { rawConfig } from "../lib/store";
import { clock, lang, t } from "../lib/i18n";

export type VehicleKind = "car" | "camper" | "bike" | "motorbike" | "trailer";

export interface Vehicle {
  name: string;
  kind: VehicleKind;
  /** time of the last position */
  at: Date | null;
  moving: boolean;
  /** km/h, only while moving */
  speed: number | null;
  /** last seen while driving, nothing since */
  lost: boolean;
  /** at this place since; null = unknown (longer than the script looks back) */
  since: Date | null;
  /** null = the script does not know where home is */
  home: boolean | null;
  /** distance from home in km */
  km: number | null;
  place: string;
  /** distance to the centre of that place in km */
  placeKm: number | null;
  /** only given when abroad */
  country: string;
  battery: number | null;
  /** address of the detail file (absolute), "" = none: the line then opens nothing */
  details: string;
}

export interface Vehicles {
  stand: Date | null;
  vehicles: Vehicle[];
  /** the file could be read at the last attempt */
  reachable: boolean;
}

export const vehicles = ref<Vehicles>({ stand: null, vehicles: [], reachable: true });

/** The file is rewritten every few minutes; older than this and the script has stopped. */
export const STALE_MS = 15 * 60_000;
/** closer to the centre than this reads "in", further out "near" */
const IN_KM = 2.5;

const KINDS: Record<string, VehicleKind> = {
  auto: "car", car: "car", wohnmobil: "camper", camper: "camper", rad: "bike", fahrrad: "bike", bike: "bike",
  motorrad: "motorbike", motorbike: "motorbike", anhaenger: "trailer", "anhänger": "trailer", wohnwagen: "trailer", trailer: "trailer",
};

function date(v: unknown): Date | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}
function number(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** The file's content → what the tile works with; unreadable entries are left out, unknown stays null. */
export function parseVehicles(d: unknown, base = ""): { stand: Date | null; vehicles: Vehicle[] } {
  const o = (d && typeof d === "object" ? d : {}) as { stand?: unknown; fahrzeuge?: unknown };
  const list = Array.isArray(o.fahrzeuge) ? o.fahrzeuge : [];
  const out: Vehicle[] = [];
  for (const e of list as Record<string, unknown>[]) {
    if (!e || typeof e !== "object" || typeof e.name !== "string" || !e.name.trim()) continue;
    const moving = e.faehrt === true;
    out.push({
      name: e.name.trim(),
      kind: KINDS[String(e.art ?? "").toLowerCase()] ?? "car",
      at: date(e.wann), moving,
      speed: moving ? number(e.kmh) : null,
      lost: !moving && e.verloren === true,
      since: moving ? null : date(e.seit),
      home: typeof e.zuhause === "boolean" ? e.zuhause : null,
      km: number(e.km),
      place: typeof e.ort === "string" ? e.ort.trim() : "",
      placeKm: number(e.ortKm),
      country: typeof e.land === "string" ? e.land.trim() : "",
      battery: number(e.akku),
      details: resolve(e.details, base),
    });
  }
  return { stand: date(o.stand), vehicles: out };
}

/** "fahrzeuge/car.json" next to the vehicles file → full address; anything unusable → "". */
function resolve(v: unknown, base: string): string {
  if (typeof v !== "string" || !v.trim()) return "";
  try { return new URL(v.trim(), base || (typeof location !== "undefined" ? location.href : "http://localhost/")).href; } catch { return ""; }
}

export function isStale(stand: Date | null, now: number): boolean {
  return !stand || now - stand.getTime() > STALE_MS;
}

/** "at home", "in Carnac (FR)", "near Hilltown" — or that the place is not known. */
export function where(v: Vehicle): string {
  if (v.home) return t("vehHome");
  if (!v.place) return t("vehUnknown");
  const place = v.country ? `${v.place} (${v.country})` : v.place;
  return t(v.placeKm !== null && v.placeKm > IN_KM ? "vehNear" : "vehIn", { place });
}

/** A moment, as short as it stays unambiguous: "14:10" today, "Fr 18:15" this week, "26.10." before that. */
export function moment(d: Date, now: Date): string {
  const loc = lang.value === "de" ? "de-DE" : "en-GB";
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  if (days <= 0) return clock(d);
  // some engines write "Fr.", some "Fr": always without the dot
  if (days < 7) return `${d.toLocaleDateString(loc, { weekday: "short" }).replace(/\.$/, "")} ${clock(d)}`;
  return d.toLocaleDateString(loc, d.getFullYear() === now.getFullYear() ? { day: "2-digit", month: "2-digit" } : { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** "driving · 62 km/h", "parked since Fr 18:15", "last seen driving, 14:10". */
export function what(v: Vehicle, now: Date): string {
  if (v.moving) return v.speed !== null ? `${t("vehDriving")} · ${Math.round(v.speed)} km/h` : t("vehDriving");
  if (v.lost) return t("vehLost", { time: v.at ? moment(v.at, now) : "–" });
  if (v.since) return t("vehParkedSince", { time: moment(v.since, now) });
  return t("vehParked");
}

/** "12 km from home" — only when away and the distance is known. */
export function fromHome(v: Vehicle): string {
  if (v.home !== false || v.km === null) return "";
  const loc = lang.value === "de" ? "de-DE" : "en-GB";
  return t("vehFromHome", { km: v.km.toLocaleString(loc, { maximumFractionDigits: v.km < 10 ? 1 : 0 }) });
}

async function poll() {
  const url = rawConfig.value.vehiclesUrl;
  if (!url) return;
  try {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    vehicles.value = { ...parseVehicles(await r.json(), new URL(url, location.href).href), reachable: true };
  } catch {
    // keep the last state: better visibly old than invisibly gone
    vehicles.value = { ...vehicles.value, reachable: false };
  }
}

export const vehiclesFeature: FeatureModule = { name: "vehicles", interval: "slow", poll };


// --- the detail window ------------------------------------------------------------------------------------------------
//
// Tapping a vehicle opens its trips of the last weeks with the route on a map, the distances, where it stood in between
// and how the tracker is doing. The data is a second file per vehicle that the same script writes (`details` in the
// vehicles file, format in the README). Unlike the vehicles file it DOES contain coordinates: the route for the map.

/** Where a trip began or ended — the same words as on the tile. */
export interface Place { home: boolean | null; place: string; placeKm: number | null; country: string }

export interface Trip {
  from: Date; to: Date;
  start: Place; end: Place;
  km: number | null;
  maxSpeed: number | null;
  avgSpeed: number | null;
  /** still driving: `to` is the latest position */
  running: boolean;
  /** the tracker woke up only on the way: the first leg (this many km, a straight line) was not seen */
  gapKm: number | null;
  /** [latitude, longitude], at least two points or none */
  route: [number, number][];
}

export interface Tracker {
  at: Date | null; reported: Date | null; online: boolean | null;
  battery: number | null; volts: number | null; rssi: number | null; satellites: number | null; accuracy: number | null;
}

export interface VehicleDetails {
  stand: Date | null;
  days: number;
  sums: { week: number | null; month: number | null; days: number | null; trips: number | null };
  tracker: Tracker;
  /** newest first */
  trips: Trip[];
  /** current position, for the map when there is no trip to show */
  position: [number, number] | null;
}

function place(v: unknown): Place {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return {
    home: typeof o.zuhause === "boolean" ? o.zuhause : null,
    place: typeof o.ort === "string" ? o.ort.trim() : "",
    placeKm: number(o.ortKm),
    country: typeof o.land === "string" ? o.land.trim() : "",
  };
}

function point(v: unknown): [number, number] | null {
  if (!Array.isArray(v) || v.length < 2) return null;
  const a = number(v[0]), b = number(v[1]);
  return a !== null && b !== null && Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : null;
}

/** The detail file → what the window works with; trips without times are left out, newest first. */
export function parseDetails(d: unknown): VehicleDetails {
  const o = (d && typeof d === "object" ? d : {}) as Record<string, unknown>;
  const s = (o.summen && typeof o.summen === "object" ? o.summen : {}) as Record<string, unknown>;
  const tr = (o.tracker && typeof o.tracker === "object" ? o.tracker : {}) as Record<string, unknown>;
  const trips: Trip[] = [];
  for (const e of (Array.isArray(o.fahrten) ? o.fahrten : []) as Record<string, unknown>[]) {
    if (!e || typeof e !== "object") continue;
    const from = date(e.ab), to = date(e.an);
    if (!from || !to) continue;
    const route = (Array.isArray(e.route) ? e.route : []).map(point).filter((p): p is [number, number] => p !== null);
    trips.push({
      from, to, start: place(e.von), end: place(e.nach), km: number(e.km),
      maxSpeed: number(e.kmhMax), avgSpeed: number(e.kmhSchnitt), running: e.laeuft === true, gapKm: number(e.ohneAnfang),
      route: route.length >= 2 ? route : [],
    });
  }
  trips.sort((a, b) => b.from.getTime() - a.from.getTime());
  return {
    stand: date(o.stand),
    days: number(o.tage) ?? 30,
    sums: { week: number(s.woche), month: number(s.monat), days: number(s.tage), trips: number(s.fahrten) },
    tracker: {
      at: date(tr.wann), reported: date(tr.gemeldet), online: typeof tr.online === "boolean" ? tr.online : null,
      battery: number(tr.akku), volts: number(tr.spannung), rssi: number(tr.empfang),
      satellites: number(tr.satelliten), accuracy: number(tr.genauigkeit),
    },
    trips,
    position: point(o.position),
  };
}

export async function loadDetails(url: string): Promise<VehicleDetails> {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return parseDetails(await r.json());
}

/** "zu Hause", "in Lakeside", "bei Hilltown (FR)" — for the start or end of a trip. */
export function placeText(p: Place): string {
  return where({ home: p.home, place: p.place, placeKm: p.placeKm, country: p.country } as Vehicle);
}

/** A place as the goal of a trip, shortest form: "Lakeside", "zu Hause", "bei Hilltown". */
export function placeShort(p: Place): string {
  if (p.home) return t("vehHome");
  if (!p.place) return t("vehUnknown");
  const name = p.country ? `${p.place} (${p.country})` : p.place;
  return p.placeKm !== null && p.placeKm > IN_KM ? t("vehNear", { place: name }) : name;
}

/** "7 min", "1 Std. 05 min", "2 Tage 14 Std." */
export function duration(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 60) return t("durMin", { m: min });
  const h = Math.floor(min / 60), m = min % 60;
  if (h < 24) return m ? t("durHourMin", { h, m: String(m).padStart(2, "0") }) : t("durHour", { h });
  const d = Math.floor(h / 24), hh = h % 24;
  // after a week the hours are noise
  return hh && d < 7 ? t("durDayHour", { d, h: hh, days: d === 1 ? t("day1") : t("dayN") }) : t("durDay", { d, days: d === 1 ? t("day1") : t("dayN") });
}

export function kmText(km: number | null): string {
  if (km === null) return "–";
  const loc = lang.value === "de" ? "de-DE" : "en-GB";
  return `${km.toLocaleString(loc, { maximumFractionDigits: km < 100 ? 1 : 0 })} km`;
}

/** Mobile signal in words; the trackers report dBm. */
export function signalText(rssi: number | null): string {
  if (rssi === null) return "";
  return t(rssi >= -75 ? "sigGood" : rssi >= -90 ? "sigFair" : "sigWeak");
}

export type TimelineEntry =
  | { kind: "trip"; trip: Trip; index: number; day: string }
  | { kind: "stop"; place: Place; from: Date | null; to: Date | null; at: [number, number] | null; day: string };

/** Heading of a day in the list: "Heute", "Gestern", "Sa, 12.12." */
export function dayLabel(d: Date, now: Date): string {
  const loc = lang.value === "de" ? "de-DE" : "en-GB";
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  if (days === 0) return t("today");
  if (days === 1) return t("yesterday");
  return d.toLocaleDateString(loc, { weekday: "short", day: "2-digit", month: "2-digit" }).replace(/\.,/, ",");
}

/**
 * Trips and the stops between them, newest first. The stop after the newest trip is "now" (to = null) unless the
 * vehicle is driving. `current` is the vehicle as the tile knows it, for where it stands now.
 */
export function timeline(d: VehicleDetails, current: Vehicle | null, now: Date): TimelineEntry[] {
  const out: TimelineEntry[] = [];
  const newest = d.trips[0];
  if (!newest?.running && current && !current.moving) {
    const from = newest ? newest.to : current.since;
    const here: Place = newest ? newest.end : { home: current.home, place: current.place, placeKm: current.placeKm, country: current.country };
    out.push({ kind: "stop", place: here, from, to: null, at: newest?.route.at(-1) ?? d.position, day: "" });
  }
  d.trips.forEach((trip, i) => {
    out.push({ kind: "trip", trip, index: i, day: dayLabel(trip.from, now) });
    const older = d.trips[i + 1];
    if (older) out.push({ kind: "stop", place: older.end, from: older.to, to: trip.from, at: older.route.at(-1) ?? null, day: dayLabel(older.to, now) });
  });
  return out;
}
