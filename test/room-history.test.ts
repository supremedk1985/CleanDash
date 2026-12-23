import { describe, expect, it, vi } from "vitest";

/** which datapoints a history adapter records, and what it answers */
const RECORDED = new Set(["wall.temp", "wall.set", "bath.humidity"]);
const asked: { ids: string[]; from: number; to: number }[] = [];
vi.mock("../src-www/lib/store", () => ({ getSource: () => ({ readCommon: async (id: string) => ({ custom: RECORDED.has(id) ? { "history.0": { enabled: true } } : undefined }) }) }));
vi.mock("../src-www/compat/iobroker", () => ({
  history: async (ids: string[], from: number, to: number) => {
    asked.push({ ids, from, to });
    return Object.fromEntries(ids.map((id) => [id, id === "wall.temp" ? [[19, from + 1000], [20, 500_000_000], [21, 700_000_000]] : []]));
  },
}));
const { hasHistory, loadRoom } = await import("../src-www/features/roomHistory");

const room = (log: Record<string, string | undefined>) => ({ name: "x", log }) as unknown as Parameters<typeof hasHistory>[0];
const DAY = 86_400_000;

describe("the record of a room", () => {
  it("is offered when temperature or humidity is recorded", async () => {
    expect(await hasHistory(room({ temperature: "wall.temp" }))).toBe(true);
    expect(await hasHistory(room({ temperature: "group.temp", humidity: "bath.humidity" }))).toBe(true);
    expect(await hasHistory(room({ temperature: "group.temp", setpoint: "wall.set" }))).toBe(false);
    expect(await hasHistory(room({}))).toBe(false);
  });
  it("starts with the value from before, takes an unchanged one from now, and leaves out what is not recorded", async () => {
    asked.length = 0;
    const from = 600_000_000, to = from + DAY;
    const r = await loadRoom(room({ temperature: "wall.temp", setpoint: "wall.set", humidity: "wall.humidity" }), from, to, { temperature: 21, setpoint: 18, humidity: 50 });
    expect(r).toEqual({ temperature: [[20, from], [21, 700_000_000]], setpoint: [[18, from]], humidity: [] });
    expect(asked).toEqual([{ ids: ["wall.temp", "wall.set"], from: from - 3 * DAY, to }]);
  });
});
