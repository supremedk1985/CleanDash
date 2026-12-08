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
export function parseVehicles(d: unknown): { stand: Date | null; vehicles: Vehicle[] } {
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
    });
  }
  return { stand: date(o.stand), vehicles: out };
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
    vehicles.value = { ...parseVehicles(await r.json()), reachable: true };
  } catch {
    // keep the last state: better visibly old than invisibly gone
    vehicles.value = { ...vehicles.value, reachable: false };
  }
}

export const vehiclesFeature: FeatureModule = { name: "vehicles", interval: "slow", poll };
