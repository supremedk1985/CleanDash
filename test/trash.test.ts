import { describe, expect, it } from "vitest";
import { byBin, byDay, calendar, collectionsFromTable, collectionsFromTypes, trashSetup, NO_COLOR } from "../src-www/features/trash";

// Wednesday, 10:00
const now = new Date(2026, 11, 23, 10);
const day = (d: number, m = 11, y = 2026) => new Date(y, m, d);
const event = (name: string, d: Date) => ({ event: name, _date: d.toISOString(), _allDay: true });

const native = {
  source: "ical", ical: "ical.0", skipsamedayathour: 18, globaloffset: 0,
  trashtypes: [
    { name: "Paper", match: "Paper bin", exactmatch: true, color: "#2764ba" },
    { name: "Residual", match: "residual", exactmatch: false, color: "#545454" },
    { name: "Organic", match: "Organic bin", exactmatch: true, color: "not a colour" },
    { name: "", match: "x" },
  ],
};
const setup = trashSetup(native);
const table = [
  event("Paper bin", day(24)), event("RESIDUAL waste", day(5, 0, 2027)), event("Paper bin", day(22, 0, 2027)),
  event("Paper bin and more", day(26)), event("Dentist", day(27)), event("Paper bin", day(20)), event("Residual", day(24)),
];

describe("trashSetup", () => {
  it("finds the event table of the calendar and the bins with their colours", () => {
    expect(setup.table).toBe("ical.0.data.table");
    expect(setup.bins).toEqual([
      { name: "Paper", match: "Paper bin", exact: true, color: "#2764ba" },
      { name: "Residual", match: "residual", exact: false, color: "#545454" },
      { name: "Organic", match: "Organic bin", exact: true, color: NO_COLOR },
    ]);
  });
  it("has no table with another source, and works for old settings without a source", () => {
    expect(trashSetup({ source: "api-awido", ical: "ical.0" }).table).toBeNull();
    expect(trashSetup({ ical: "system.adapter.ical.1" }).table).toBe("ical.1.data.table");
    expect(trashSetup(null)).toEqual({ table: null, bins: [], offset: 0, overAt: 18 });
  });
});

describe("collectionsFromTable", () => {
  it("takes every date of the bins that are set up, matched as the adapter does it", () => {
    const c = collectionsFromTable(JSON.stringify(table), setup, now);
    expect(c.map((x) => [x.name, x.days])).toEqual([["Paper", 1], ["Residual", 1], ["Residual", 13], ["Paper", 30]]);
    expect(c.some((x) => x.name === "Dentist")).toBe(false);
  });
  it("drops today's collection once its hour is over", () => {
    const today = [event("Paper bin", day(23))];
    expect(collectionsFromTable(today, setup, new Date(2026, 11, 23, 17, 59)).map((x) => x.days)).toEqual([0]);
    expect(collectionsFromTable(today, setup, new Date(2026, 11, 23, 18, 0))).toEqual([]);
  });
  it("counts whole days across the change to summer time", () => {
    const c = collectionsFromTable([event("Paper bin", day(30, 2, 2026))], setup, new Date(2026, 2, 28, 9));
    expect(c[0].days).toBe(2);
  });
  it("shifts by the offset of the settings and lists a bin once per day", () => {
    const c = collectionsFromTable([event("Paper bin", day(24)), event("Paper bin", day(24))], { ...setup, offset: 1 }, now);
    expect(c.map((x) => x.days)).toEqual([2]);
  });
  it("makes nothing out of rubbish", () => {
    for (const raw of [null, undefined, "", "{", "{}", 7, [null, {}, { event: "Paper bin" }, { event: 3, _date: "x" }]]) expect(collectionsFromTable(raw, setup, now)).toEqual([]);
  });
});

describe("collectionsFromTypes", () => {
  it("knows the next date of each bin and recounts the days itself", () => {
    const c = collectionsFromTypes(JSON.stringify([
      { name: "Residual", nextDate: day(5, 0, 2027).getTime(), daysLeft: 99, _color: "#545454" },
      { name: "Paper", nextDate: day(24).getTime(), _color: "blue" },
      { name: "Old", nextDate: day(1).getTime() }, { name: "Never", nextDate: 0 },
    ]), now);
    expect(c.map((x) => [x.name, x.days, x.color])).toEqual([["Paper", 1, NO_COLOR], ["Residual", 13, "#545454"]]);
  });
});

describe("grouping", () => {
  const c = collectionsFromTable(table, setup, now);
  it("puts bins of the same day together", () => {
    expect(byDay(c).map((d) => [d.days, d.bins.map((b) => b.name)])).toEqual([[1, ["Paper", "Residual"]], [13, ["Residual"]], [30, ["Paper"]]]);
  });
  it("lists every bin with its dates, one without a date last", () => {
    expect(byBin(c, setup.bins).map((b) => [b.name, b.dates.map((d) => d.days)])).toEqual([["Paper", [1, 30]], ["Residual", [1, 13]], ["Organic", []]]);
  });
  it("draws whole weeks from this Monday to the week of the last date", () => {
    const w = calendar(byDay(c), now);
    expect(w).toHaveLength(5);
    expect(w.every((x) => x.length === 7)).toBe(true);
    expect(w[0][0].date).toEqual(day(21));
    expect(w[0].map((x) => x.past)).toEqual([true, true, false, false, false, false, false]);
    expect(w[0][2].today).toBe(true);
    expect(w[0][3].bins.map((b) => b.name)).toEqual(["Paper", "Residual"]);
    expect(w[4][4].bins.map((b) => b.name)).toEqual(["Paper"]);
    expect(w.flat().reduce((n, x) => n + x.bins.length, 0)).toBe(4);
  });
  it("shows at least four weeks, also on a Sunday", () => {
    const w = calendar([], new Date(2026, 11, 27));
    expect(w).toHaveLength(4);
    expect(w[0][6].today).toBe(true);
  });
});
