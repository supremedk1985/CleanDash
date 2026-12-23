/**
 * Recorded values that are only written when they change: a value holds until the next one. Pure functions for that kind
 * of series, used by the history windows.
 */
export type Point = [value: number, at: number];

/** Raw history → numbers in order of time; gaps and texts are left out. */
export function points(raw: [unknown, number][] | undefined): Point[] {
  return (raw ?? []).filter((p): p is Point => typeof p[0] === "number" && Number.isFinite(p[0])).sort((a, b) => a[1] - b[1]);
}

/**
 * Only what matters from `from` on: the value that still held at that moment starts the series, older ones are dropped.
 * Nothing before `from`: the series starts with its first value — or, when it is empty because nothing changed, with
 * `unchanged`, the value known otherwise.
 */
export function since(s: Point[], from: number, unchanged: number | null = null): Point[] {
  const before = [...s].reverse().find((p) => p[1] <= from);
  const after = s.filter((p) => p[1] > from);
  if (before) return [[before[0], from], ...after];
  return after.length || unchanged === null ? after : [[unchanged, from]];
}

/** Mean between two times, weighted with how long each value held; null before the first value. */
export function meanBetween(s: Point[], from: number, to: number): number | null {
  let sum = 0, time = 0;
  for (let i = 0; i < s.length; i++) {
    const a = Math.max(s[i][1], from), b = Math.min(s[i + 1]?.[1] ?? to, to);
    if (b > a) { sum += s[i][0] * (b - a); time += b - a; }
  }
  return time > 0 ? sum / time : null;
}

/** The middle value by time held: a few short dips (a window was open) do not move it. */
export function usualValue(s: Point[], to: number): number | null {
  const held = s.map((p, i) => ({ v: p[0], t: Math.max(0, (s[i + 1]?.[1] ?? to) - p[1]) })).sort((a, b) => a.v - b.v);
  const half = held.reduce((x, h) => x + h.t, 0) / 2;
  let sum = 0;
  for (const h of held) { sum += h.t; if (sum >= half) return h.v; }
  return null;
}

export interface Extremes { low: { value: number; at: number }; high: { value: number; at: number } }
/** Lowest and highest value with the time each was first reached. */
export function extremes(s: Point[]): Extremes | null {
  if (!s.length) return null;
  let low = s[0], high = s[0];
  for (const p of s) { if (p[0] < low[0]) low = p; if (p[0] > high[0]) high = p; }
  return { low: { value: low[0], at: low[1] }, high: { value: high[0], at: high[1] } };
}

/**
 * For drawing a line through such values: where one held for a long time (`gap`), a point is added just before the next
 * change. Without it a room that kept 19° for six hours and then cooled down would seem to cool all the time.
 */
export function held(s: Point[], to: number, gap = 30 * 60_000): Point[] {
  const out: Point[] = [];
  s.forEach((p, i) => {
    out.push(p);
    const next = s[i + 1];
    if (next && next[1] - p[1] > gap) out.push([p[0], next[1] - gap / 3]);
  });
  const last = s[s.length - 1];
  if (last && to > last[1]) out.push([last[0], to]);
  return out;
}
