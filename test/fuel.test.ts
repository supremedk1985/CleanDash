import { describe, expect, it } from "vitest";
import {
  bestHour, cents, dailyRanges, dayRange, hourProfile, lowestOf, openingHours, parseStations, pricePoints, priceParts, ranking, stationIds, type PricePoint,
} from "../src-www/features/fuel";

const now = new Date(2026, 11, 23, 21, 0);
const at = (h: number, m = 0, d = 23) => new Date(2026, 11, d, h, m).getTime();
const st = (val: unknown, lc: number) => ({ val, ts: at(20, 55), lc });

/** Two stations as the tankerkoenig adapter writes them; the second one is closed and has no E5. */
function states() {
  const P = "tk.0.stations";
  return {
    [`${P}.0.name`]: st("North Station", at(1)), [`${P}.0.status`]: st("open", at(6)), [`${P}.0.wholeDay`]: st(false, at(1)),
    [`${P}.0.openingTimes`]: st('[{"text":"daily","start":"06:00:00","end":"22:00:00"}]', at(1)),
    [`${P}.0.e10.feed`]: st(1.829, at(20, 45)), [`${P}.0.e10.difference`]: st(-0.02, at(20, 45)),
    [`${P}.0.e10.minmax.feed_min`]: st(1.749, at(11, 10)), [`${P}.0.e10.minmax.feed_max`]: st(1.989, at(12, 12)),
    [`${P}.0.e5.feed`]: st(1.889, at(20, 45)),
    [`${P}.1.name`]: st("South Station", at(1)), [`${P}.1.status`]: st("closed", at(20)), [`${P}.1.openingTimes`]: st("no Data", at(1)),
    [`${P}.1.e10.feed`]: st(1.799, at(19)), [`${P}.1.e10.minmax.feed_min`]: st(1.749, at(10, 49)), [`${P}.1.e10.minmax.feed_max`]: st(1.979, at(12, 22)),
    [`${P}.1.e5.feed`]: st(0, at(19)),
  };
}

describe("parseStations", () => {
  const s = parseStations(states(), "tk.0", [0, 1, 2], now);
  it("reads price, last change, day's extremes with their time, state and hours", () => {
    expect(s.map((x) => [x.name, x.open, x.hours])).toEqual([["North Station", true, [{ days: "daily", from: "06:00", to: "22:00" }]], ["South Station", false, []]]);
    expect(s[0].fuels.e10).toEqual({ price: 1.829, change: -0.02, since: at(20, 45), low: { price: 1.749, at: at(11, 10) }, high: { price: 1.989, at: at(12, 12) } });
  });
  it("leaves out a fuel without a price and extremes that are not from today", () => {
    expect(s[1].fuels.e5).toBeUndefined();
    expect(s[0].fuels.e5).toMatchObject({ price: 1.889, low: null, high: null });
    const night = parseStations({ ...states(), "tk.0.stations.0.e10.minmax.feed_min": st(0, at(0, 5)), "tk.0.stations.0.e10.minmax.feed_max": st(1.98, at(12, 0, 22)) }, "tk.0", [0], now);
    expect(night[0].fuels.e10).toMatchObject({ low: null, high: null });
  });
  it("asks for every datapoint it reads", () => {
    const ids = [...stationIds("tk.0", 0), ...stationIds("tk.0", 1)];
    expect(Object.keys(states()).filter((id) => !ids.includes(id))).toEqual([]);
  });
  it("puts open stations first and then the cheaper one", () => {
    expect(ranking(s, "e10").map((x) => x.name)).toEqual(["North Station", "South Station"]);
    expect(ranking(s, "e5").map((x) => x.name)).toEqual(["North Station"]);
  });
  it("finds the day's low and high over all stations, the earlier one on a tie", () => {
    expect(dayRange(s, "e10")).toEqual({ low: { price: 1.749, at: at(10, 49), station: "South Station" }, high: { price: 1.989, at: at(12, 12), station: "North Station" } });
    expect(dayRange(s, "diesel")).toBeNull();
  });
});

describe("numbers", () => {
  it("splits the tenth of a cent off without rounding errors", () => {
    expect([1.829, 2.1, 1.999, 1.7].map(priceParts)).toEqual([[1.82, "9"], [2.1, "0"], [1.99, "9"], [1.7, "0"]]);
  });
  it("counts differences in whole cents", () => { expect([cents(1.829, 1.749), cents(1.749, 1.829), cents(1.829, 1.829)]).toEqual([8, -8, 0]); });
  it("reads opening hours only from a list", () => {
    expect(openingHours("no data")).toEqual([]);
    expect(openingHours("[broken")).toEqual([]);
    expect(openingHours(null)).toEqual([]);
  });
});

describe("recorded prices", () => {
  /** cheap in the last hour before noon, dearest right after it, one day like the other */
  const day = (d: number): PricePoint[] => [[1.85, at(6, 0, d)], [1.8, at(9, 0, d)], [1.75, at(11, 0, d)], [1.95, at(12, 0, d)], [1.9, at(16, 0, d)], [1.87, at(20, 0, d)]];
  const week = [18, 19, 20, 21, 22, 23].flatMap(day);

  it("keeps only real changes, in order", () => {
    expect(pricePoints([[1.8, 30], [null, 5], [1.9, 10], [1.9, 20], [0, 25], ["x", 40]])).toEqual([[1.9, 10], [1.8, 30]]);
  });
  it("finds the hour that is usually cheapest", () => {
    const p = hourProfile(week, now);
    expect([p[0].hour, p[p.length - 1].hour]).toEqual([6, 20]);
    expect(bestHour(p)?.hour).toBe(11);
    const mean = (3 * 1.85 + 2 * 1.8 + 1.75 + 4 * 1.95 + 4 * 1.9 + 1.87) / 15;
    expect(bestHour(p)!.cents).toBeCloseTo((1.75 - mean) * 100, 1);
    expect(p.reduce((s, x) => s + x.cents, 0)).toBeCloseTo(0, 0);          // deviations from the mean cancel out
  });
  it("needs three whole days, and does not count today", () => {
    expect(hourProfile([20, 21, 22, 23].flatMap(day), now)).toEqual([]);
    expect(hourProfile([19, 20, 21, 22, 23].flatMap(day), now)).not.toEqual([]);
    expect(hourProfile([], now)).toEqual([]);
  });
  it("does not take the price before the record began for a change in the night", () => {
    expect(hourProfile([[1.87, at(3, 0, 17)] as PricePoint, ...week], now)[0].hour).toBe(6);
  });
  it("names no hour when none stands out", () => {
    expect(bestHour([{ hour: 6, cents: -0.4 }, { hour: 7, cents: 0.4 }])).toBeNull();
    expect(bestHour([])).toBeNull();
  });
  it("spans every day from its lowest to its highest price, a quiet day at the price from before", () => {
    const a: PricePoint[] = [[1.9, at(8, 0, 20)], [1.8, at(18, 0, 20)], [1.95, at(12, 0, 22)]], b: PricePoint[] = [[1.75, at(10, 0, 22)]];
    expect(dailyRanges([a, b], 5, now)).toEqual([
      { day: at(0, 0, 20), low: 1.8, high: 1.9 }, { day: at(0, 0, 21), low: 1.8, high: 1.8 },
      { day: at(0, 0, 22), low: 1.75, high: 1.95 }, { day: at(0, 0, 23), low: 1.75, high: 1.95 },
    ]);
  });
  it("takes the best price at any time from several stations", () => {
    expect(lowestOf([[[1.9, 0], [1.7, 20], [1.95, 40]], [[1.8, 10], [1.85, 30]]])).toEqual([[1.9, 0], [1.8, 10], [1.7, 20], [1.85, 40]]);
  });
});
