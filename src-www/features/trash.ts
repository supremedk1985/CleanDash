/**
 * Every collection of the coming weeks, for the window behind the bin ticker.
 *
 * The trashschedule adapter keeps only the NEXT date of each bin. The dates after that are in its source: with an iCal
 * calendar that is the event table of the ical adapter (`<ical instance>.data.table`), which reaches as many days ahead
 * as that adapter looks. Bins, colours and the way an entry is matched to a bin come from the trashschedule settings, so
 * the window never shows an entry the ticker would not know (a private appointment in the same calendar, a bin that is
 * not set up). With another source, or when the table cannot be read, the next date per bin (`type.json`) has to do.
 *
 * Everything that calculates is a pure function, tested in test/trash.test.ts.
 */
import { getSource } from "../lib/store";
import { trashColors } from "../lib/tiles";

export const NO_COLOR = "#9ca3af";
const DAY = 86_400_000;

export interface TrashSetup {
  /** event table of the ical adapter; null with another source */
  table: string | null;
  bins: { name: string; match: string; exact: boolean; color: string }[];
  /** days added to every date (setting of the adapter) */
  offset: number;
  /** from this hour on today's collection is over */
  overAt: number;
}

/** One bin on one day. */
export interface Collection { name: string; color: string; date: Date; days: number }
export interface CollectionDay { date: Date; days: number; bins: { name: string; color: string }[] }
/** One bin with all its dates, soonest first. */
export interface BinDates { name: string; color: string; dates: Collection[] }
export interface CalendarCell { date: Date; past: boolean; today: boolean; bins: { name: string; color: string }[] }

function midnight(d: Date, plus = 0): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus);
}
/** Whole days between two midnights; rounding takes care of the 23- and 25-hour days. */
function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY);
}
function list(raw: unknown): Record<string, unknown>[] {
  let v = raw;
  if (typeof v === "string") {
    try { v = JSON.parse(v || "[]"); } catch { return []; }
  }
  return Array.isArray(v) ? v.filter((e): e is Record<string, unknown> => !!e && typeof e === "object") : [];
}

/** The settings of the trashschedule instance (its `native`) → what is needed here. */
export function trashSetup(native: unknown): TrashSetup {
  const n = (native && typeof native === "object" ? native : {}) as Record<string, unknown>;
  const colors = trashColors(native);
  const ical = typeof n.ical === "string" ? n.ical.trim().replace(/^system\.adapter\./, "") : "";
  const hour = Number(n.skipsamedayathour);
  return {
    // older versions of the adapter have no "source": they only knew calendars
    table: ical && (n.source === undefined || n.source === "" || n.source === "ical") ? `${ical}.data.table` : null,
    bins: list(n.trashtypes)
      .filter((b) => typeof b.name === "string" && b.name && typeof b.match === "string" && b.match)
      .map((b) => ({ name: b.name as string, match: b.match as string, exact: b.exactmatch === true, color: colors[b.name as string] ?? NO_COLOR })),
    offset: Number.isFinite(Number(n.globaloffset)) ? Number(n.globaloffset) : 0,
    overAt: Number.isFinite(hour) && hour > 0 && hour <= 23 ? hour : 18,
  };
}

/** The ical adapter's event table → all collections from today on, matched to the bins as trashschedule does it. */
export function collectionsFromTable(raw: unknown, s: TrashSetup, now: Date): Collection[] {
  const today = midnight(now);
  const out: Collection[] = [];
  for (const e of list(raw)) {
    const at = new Date(e._date as string);
    if (typeof e.event !== "string" || Number.isNaN(at.getTime())) continue;
    const date = midnight(at, s.offset);
    const days = daysBetween(today, date);
    if (days < 0 || (days === 0 && now.getHours() >= s.overAt)) continue;
    for (const b of s.bins) {
      const hit = b.exact ? e.event === b.match : e.event.toLowerCase().includes(b.match.toLowerCase());
      if (hit && !out.some((x) => x.name === b.name && x.days === days)) out.push({ name: b.name, color: b.color, date, days });
    }
  }
  return out.sort((a, b) => a.days - b.days);
}

/** `type.json` of the trashschedule adapter: the next date of each bin. */
export function collectionsFromTypes(raw: unknown, now: Date): Collection[] {
  const today = midnight(now);
  return list(raw)
    .filter((e) => typeof e.name === "string" && Number.isFinite(Number(e.nextDate)) && Number(e.nextDate) > 0)
    .map((e) => {
      const date = midnight(new Date(Number(e.nextDate)));
      return { name: e.name as string, color: typeof e._color === "string" && /^#[0-9a-f]{3,8}$/i.test(e._color) ? e._color : NO_COLOR, date, days: daysBetween(today, date) };
    })
    .filter((c) => c.days >= 0)
    .sort((a, b) => a.days - b.days);
}

/** The same collections grouped by day: several bins may go on one day. */
export function byDay(all: Collection[]): CollectionDay[] {
  const out: CollectionDay[] = [];
  for (const c of [...all].sort((a, b) => a.days - b.days)) {
    let d = out.find((x) => x.days === c.days);
    if (!d) out.push((d = { date: c.date, days: c.days, bins: [] }));
    d.bins.push({ name: c.name, color: c.color });
  }
  return out;
}

/** One entry per bin, the soonest bin first; a bin that is set up but has no date stays in the list, at the end. */
export function byBin(all: Collection[], bins: { name: string; color: string }[] = []): BinDates[] {
  const names = [...new Set([...all.map((c) => c.name), ...bins.map((b) => b.name)])];
  return names
    .map((name) => {
      const dates = all.filter((c) => c.name === name).sort((a, b) => a.days - b.days);
      return { name, color: dates[0]?.color ?? bins.find((b) => b.name === name)?.color ?? NO_COLOR, dates };
    })
    .sort((a, b) => (a.dates[0]?.days ?? Infinity) - (b.dates[0]?.days ?? Infinity));
}

/** Whole weeks (Monday to Sunday) from this one to the week of the last known collection; never less than `least`. */
export function calendar(days: CollectionDay[], now: Date, least = 4): CalendarCell[][] {
  const today = midnight(now);
  const monday = midnight(now, -((now.getDay() + 6) % 7));
  const last = days.length ? days[days.length - 1].date : today;
  const weeks = Math.max(least, Math.floor(daysBetween(monday, last) / 7) + 1);
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = midnight(monday, w * 7 + d);
      const away = daysBetween(today, date);
      return { date, past: away < 0, today: away === 0, bins: days.find((x) => x.days === away)?.bins ?? [] };
    }));
}

export interface TrashOutlook {
  bins: BinDates[];
  days: CollectionDay[];
  /** false: only the next date of each bin is known (no calendar behind it) */
  whole: boolean;
}

/** Reads the dates once, when the window opens: the table is large and changes at most every half hour. */
export async function loadOutlook(instance: string, now = new Date()): Promise<TrashOutlook> {
  const source = getSource();
  const setup = trashSetup(await source.readNative(`system.adapter.${instance}`));
  const ids = [`${instance}.type.json`, ...(setup.table ? [setup.table] : [])];
  const v = await source.read(ids);
  const table = setup.table ? collectionsFromTable(v[setup.table], setup, now) : [];
  const all = table.length ? table : collectionsFromTypes(v[`${instance}.type.json`], now);
  return { bins: byBin(all, setup.bins), days: byDay(all), whole: table.length > 0 };
}
