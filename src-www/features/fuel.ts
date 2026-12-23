/**
 * Fuel prices (tankerkoenig adapter): the cheapest price for the tile, every station with today's low and high for the
 * window, and — when the history adapter records the prices — their course and the hour that is usually cheapest.
 *
 * Quirks of the adapter: a price of 0 means "none" (after midnight, until the station opens); `minmax.lastUpdate_min`
 * stays at the reset after midnight when the first price of the day is also the lowest, so the time of the low is taken
 * from the last change of the value itself.
 *
 * Everything that calculates is a pure function, tested in test/fuel.test.ts.
 */
import { computed, ref } from "vue";
import { fetchBulk, fetchState, fetchStates, history, type StateInfo } from "../compat/iobroker";
import type { FeatureModule } from "./registry";
import { rawConfig } from "../lib/store";
import { num } from "../lib/values";

export interface FuelEntry {
  station: string;
  price: number;
  delta: number;
}

export interface Fuel {
  e10: FuelEntry;
  diesel: FuelEntry;
}

export const fuel = ref<Fuel>({
  e10: { station: "", price: 0, delta: 0 },
  diesel: { station: "", price: 0, delta: 0 },
});

export type FuelKind = "e10" | "diesel" | "e5";
export const FUEL_KINDS: FuelKind[] = ["e10", "diesel", "e5"];
export const FUEL_NAME: Record<FuelKind, string> = { e10: "E10", diesel: "Diesel", e5: "Super E5" };

export interface StationFuel {
  price: number;
  /** the last change in euros, and when it came */
  change: number;
  since: number;
  /** today's lowest and highest price; null before the first price of the day */
  low: { price: number; at: number } | null;
  high: { price: number; at: number } | null;
}
export interface OpeningHours { days: string; from: string; to: string }
export interface Station {
  index: number;
  name: string;
  /** null = the adapter does not say */
  open: boolean | null;
  allDay: boolean;
  hours: OpeningHours[];
  fuels: Partial<Record<FuelKind, StationFuel>>;
}

/** The adapter's "openingTimes": a JSON list, or "no Data". */
export function openingHours(raw: unknown): OpeningHours[] {
  if (typeof raw !== "string" || !raw.trim().startsWith("[")) return [];
  try {
    return (JSON.parse(raw) as Record<string, unknown>[])
      .filter((e) => e && typeof e.start === "string" && typeof e.end === "string")
      .map((e) => ({ days: typeof e.text === "string" ? e.text : "", from: String(e.start).slice(0, 5), to: String(e.end).slice(0, 5) }));
  } catch { return []; }
}

const FIELDS = ["feed", "difference", "minmax.feed_min", "minmax.feed_max"];
/** Every datapoint of one station the window needs. */
export function stationIds(prefix: string, i: number): string[] {
  const s = `${prefix}.stations.${i}`;
  return [...["name", "status", "wholeDay", "openingTimes"].map((x) => `${s}.${x}`), ...FUEL_KINDS.flatMap((k) => FIELDS.map((x) => `${s}.${k}.${x}`))];
}

/** Raw states → stations; one without a name does not exist, a fuel without a price is left out. */
export function parseStations(v: Record<string, StateInfo | null>, prefix: string, indexes: number[], now: Date): Station[] {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const out: Station[] = [];
  for (const index of indexes) {
    const g = (x: string) => v[`${prefix}.stations.${index}.${x}`] ?? null;
    const name = g("name")?.val;
    if (typeof name !== "string" || !name.trim()) continue;
    const extreme = (s: StateInfo | null) => {
      const p = num(s?.val);
      return p !== null && p > 0 && s!.lc >= midnight ? { price: p, at: s!.lc } : null;
    };
    const fuels: Station["fuels"] = {};
    for (const k of FUEL_KINDS) {
      const feed = g(`${k}.feed`);
      const price = num(feed?.val);
      if (price === null || price <= 0) continue;
      fuels[k] = { price, change: num(g(`${k}.difference`)?.val) ?? 0, since: feed!.lc, low: extreme(g(`${k}.minmax.feed_min`)), high: extreme(g(`${k}.minmax.feed_max`)) };
    }
    const status = g("status")?.val;
    out.push({
      index, name: name.trim(), open: status === "open" ? true : status === "closed" ? false : null,
      allDay: g("wholeDay")?.val === true, hours: openingHours(g("openingTimes")?.val), fuels,
    });
  }
  return out;
}

/** Stations that sell this fuel, open ones first, then by price. */
export function ranking(stations: Station[], kind: FuelKind): Station[] {
  return stations.filter((s) => s.fuels[kind])
    .sort((a, b) => Number(a.open === false) - Number(b.open === false) || a.fuels[kind]!.price - b.fuels[kind]!.price || a.index - b.index);
}

export interface DayRange { low: { price: number; at: number; station: string }; high: { price: number; at: number; station: string } }
/** Lowest and highest price of the day over all stations; null while there is none yet. */
export function dayRange(stations: Station[], kind: FuelKind): DayRange | null {
  const of = (which: "low" | "high") => stations.flatMap((s) => { const x = s.fuels[kind]?.[which]; return x ? [{ ...x, station: s.name }] : []; });
  const lows = of("low").sort((a, b) => a.price - b.price || a.at - b.at);
  const highs = of("high").sort((a, b) => b.price - a.price || a.at - b.at);
  return lows.length && highs.length ? { low: lows[0], high: highs[0] } : null;
}

/** 1.829 → "1.82" and "9": the pump shows the tenth of a cent small and raised. */
export function priceParts(p: number): [number, string] {
  const tenths = Math.round(p * 1000);
  return [Math.floor(tenths / 10) / 100, String(tenths % 10)];
}

/** Difference in whole cents. */
export function cents(a: number, b: number): number { return Math.round((a - b) * 100); }

// --- recorded prices ----------------------------------------------------------------------------------------------

export type PricePoint = [price: number, at: number];

/** Recorded values → prices in order of time; gaps, zeros and repeated values are left out. */
export function pricePoints(raw: [unknown, number][]): PricePoint[] {
  const s = raw.filter((p): p is PricePoint => typeof p[0] === "number" && p[0] > 0).sort((a, b) => a[1] - b[1]);
  return s.filter((p, i) => i === 0 || p[0] !== s[i - 1][0]);
}

/** Mean of a price that holds until the next one, between two times; null before the first price. */
function meanBetween(s: PricePoint[], from: number, to: number): number | null {
  let sum = 0, time = 0;
  for (let i = 0; i < s.length; i++) {
    const a = Math.max(s[i][1], from), b = Math.min(s[i + 1]?.[1] ?? to, to);
    if (b > a) { sum += s[i][0] * (b - a); time += b - a; }
  }
  return time > 0 ? sum / time : null;
}

/** The best price at any time when several stations are recorded. */
export function lowestOf(all: PricePoint[][]): PricePoint[] {
  const times = [...new Set(all.flatMap((s) => s.map((p) => p[1])))].sort((a, b) => a - b);
  const at = (s: PricePoint[], t: number) => { let v = Infinity; for (const p of s) { if (p[1] > t) break; v = p[0]; } return v; };
  return pricePoints(times.map((t) => [Math.min(...all.map((s) => at(s, t))), t] as [unknown, number]).filter((p) => p[0] !== Infinity));
}

export interface DayPrices { day: number; low: number; high: number }
/** Lowest and highest price of every day over all stations, for the last `days` days including today. */
export function dailyRanges(all: PricePoint[][], days: number, now: Date): DayPrices[] {
  const out: DayPrices[] = [];
  for (let back = days - 1; back >= 0; back--) {
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back).getTime();
    const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back + 1).getTime();
    const prices = all.flatMap((s) => {
      const inside = s.filter((p) => p[1] >= from && p[1] < to).map((p) => p[0]);
      // a day without a change: the price from before still holds
      const before = inside.length ? undefined : [...s].reverse().find((p) => p[1] < from)?.[0];
      return before === undefined ? inside : [before];
    });
    if (prices.length) out.push({ day: from, low: Math.min(...prices), high: Math.max(...prices) });
  }
  return out;
}

export interface HourPrice { hour: number; cents: number }
/**
 * How much each hour usually differs from the mean of its day, in cents: over all whole days in the record (not today,
 * which is not over). Hours in which no price ever moves are the night, when the stations are closed. Needs three days.
 */
export function hourProfile(s: PricePoint[], now: Date): HourPrice[] {
  if (s.length < 2) return [];
  // the first point is the price before the record began, not a move
  const moved = s.slice(1).map((p) => new Date(p[1]).getHours());
  const first = Math.min(...moved), last = Math.max(...moved);
  const sum = new Map<number, number>();
  let days = 0;
  const d = new Date(s[0][1]);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  for (let day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); day.getTime() < today; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
    const at = (h: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h).getTime();
    const mean = meanBetween(s, at(first), at(last + 1));
    if (mean === null) continue;
    for (let h = first; h <= last; h++) sum.set(h, (sum.get(h) ?? 0) + ((meanBetween(s, at(h), at(h + 1)) ?? mean) - mean));
    days++;
  }
  if (days < 3 || last - first < 3) return [];
  return [...sum.entries()].sort((a, b) => a[0] - b[0]).map(([hour, x]) => ({ hour, cents: Math.round((x / days) * 1000) / 10 }));
}

/** The usually cheapest hour; null when no hour stands out by at least one cent. */
export function bestHour(p: HourPrice[]): HourPrice | null {
  const b = [...p].sort((x, y) => x.cents - y.cents)[0];
  return b && b.cents <= -1 ? b : null;
}

// --- state --------------------------------------------------------------------------------------------------------

/** The tankerkoenig instance from the settings */
const inst = () => (rawConfig.value.fuelInstance ?? "").replace(/^system\.adapter\./, "");

export const stations = ref<Station[]>([]);
/** time of the adapter's last answer from the price service */
export const fuelStand = ref<number | null>(null);
export const fuelLow = computed(() => ({ e10: dayRange(stations.value, "e10")?.low ?? null, diesel: dayRange(stations.value, "diesel")?.low ?? null }));

async function fetchEntry(kind: "e10" | "diesel"): Promise<FuelEntry> {
  const [station, price, delta] = await Promise.all([
    fetchState<string>(`${inst()}.stations.cheapest.${kind}.name`),
    fetchState<number>(`${inst()}.stations.cheapest.${kind}.short`),
    fetchState<number>(`${inst()}.stations.cheapest.${kind}.difference`),
  ]);
  // the adapter writes the short price as text ("2.01"); the tile formats numbers
  return { station, price: Number(price), delta: Number(delta) };
}

const MAX_STATIONS = 20;
let indexes: number[] | null = null;

/** Reads every station that is set up in the adapter; which ones there are is looked up once and with every opened window. */
export async function loadStations(again = false): Promise<void> {
  const p = inst();
  if (!p) return;
  if (!indexes || again) {
    const all = Array.from({ length: MAX_STATIONS }, (_, i) => i);
    const names = await fetchBulk(all.map((i) => `${p}.stations.${i}.name`));
    indexes = all.filter((i) => typeof names[`${p}.stations.${i}.name`] === "string");
  }
  const update = `${p}.stations.lastUpdate`;
  const v = await fetchStates([...indexes.flatMap((i) => stationIds(p, i)), update]);
  stations.value = parseStations(v, p, indexes, new Date());
  fuelStand.value = num(v[update]?.val);
}

/** Recorded prices per station name — only of stations whose price the history adapter logs; otherwise empty. */
export async function loadPrices(kind: FuelKind, days: number, to = Date.now()): Promise<{ station: string; points: PricePoint[] }[]> {
  const p = inst();
  const list = stations.value.filter((s) => s.fuels[kind]);
  if (!p || !list.length) return [];
  const id = (s: Station) => `${p}.stations.${s.index}.${kind}.feed`;
  const v = await history(list.map(id), to - days * 86_400_000, to);
  return list.map((s) => ({ station: s.name, points: pricePoints(v[id(s)] ?? []) })).filter((x) => x.points.length > 0);
}

async function poll() {
  const [e10, diesel] = await Promise.all([fetchEntry("e10"), fetchEntry("diesel")]);
  fuel.value = { e10, diesel };
  await loadStations();
}

export const fuelFeature: FeatureModule = { name: "fuel", interval: "slow", poll };
