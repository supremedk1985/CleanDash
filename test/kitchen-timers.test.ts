import { describe, expect, it } from "vitest";
import { countdown, deviceFolder, DONE_MS, parseTimers, RINGING_MS, timersAt } from "../src-www/features/timers";

const DEV = "alexa2.0.Echo-Devices.ABC";
const T0 = Date.UTC(2026, 0, 10, 17, 0, 0);

describe("deviceFolder", () => {
  it("takes the device itself or any datapoint below Timer", () => {
    expect(deviceFolder(DEV)).toBe(DEV);
    expect(deviceFolder(`${DEV}.Timer.activeTimerList`)).toBe(DEV);
    expect(deviceFolder(`${DEV}.Timer`)).toBe(DEV);
    expect(deviceFolder(` ${DEV}. `)).toBe(DEV);
    expect(deviceFolder(undefined)).toBe("");
  });
});

describe("parseTimers", () => {
  it("reads the adapter's list as text", () => {
    const json = JSON.stringify([{ id: "a1", triggerTime: T0 + 60_000, label: " Nudeln ", durationMillis: 600_000 }, { id: "a2", triggerTime: T0 + 5_000 }]);
    expect(parseTimers(json, DEV)).toEqual([
      { key: `${DEV}#a1`, device: DEV, label: "Nudeln", endsAt: T0 + 60_000, duration: 600_000 },
      { key: `${DEV}#a2`, device: DEV, label: "", endsAt: T0 + 5_000, duration: null },
    ]);
  });
  it("accepts an array and leaves out what has no end time", () => {
    expect(parseTimers([{ id: 1, triggerTime: "x" }, null, { id: 2, triggerTime: 0 }, { triggerTime: T0 }], DEV)).toEqual([
      { key: `${DEV}#3`, device: DEV, label: "", endsAt: T0, duration: null },
    ]);
  });
  it("gives nothing for an empty, missing or broken value", () => {
    for (const v of ["", "[]", "{", null, undefined, 0, "null", { a: 1 }]) expect(parseTimers(v, DEV)).toEqual([]);
  });
});

describe("timersAt", () => {
  const all = parseTimers([
    { id: "late", triggerTime: T0 + 600_000, durationMillis: 1_200_000 },
    { id: "soon", triggerTime: T0 + 30_000, durationMillis: 60_000 },
  ], DEV);

  it("sorts by what ends first and says how much is over", () => {
    const v = timersAt(all, T0);
    expect(v.map((t) => t.key)).toEqual([`${DEV}#soon`, `${DEV}#late`]);
    expect(v[0]).toMatchObject({ left: 30_000, progress: 0.5, done: false });
    expect(v[1]).toMatchObject({ left: 600_000, progress: 0.5, done: false });
  });
  it("shows a finished timer for a minute and then drops it, although the adapter still lists it", () => {
    expect(timersAt(all, T0 + 30_000)[0]).toMatchObject({ left: 0, done: true, progress: 1 });
    expect(timersAt(all, T0 + 30_000 + DONE_MS - 1).map((t) => t.key)).toContain(`${DEV}#soon`);
    expect(timersAt(all, T0 + 30_000 + DONE_MS).map((t) => t.key)).toEqual([`${DEV}#late`]);
  });
  it("keeps it while the device still rings, but not for ever", () => {
    const ringing = { [DEV]: true };
    expect(timersAt(all, T0 + 30_000 + DONE_MS + 1, ringing).map((t) => t.key)).toContain(`${DEV}#soon`);
    expect(timersAt(all, T0 + 30_000 + RINGING_MS, ringing).map((t) => t.key)).not.toContain(`${DEV}#soon`);
    // ringing on another device does not keep this one
    expect(timersAt(all, T0 + 30_000 + DONE_MS + 1, { other: true }).map((t) => t.key)).toEqual([`${DEV}#late`]);
  });
  it("is empty when nothing runs — then the tile is not shown", () => {
    expect(timersAt([], T0)).toEqual([]);
    expect(timersAt(all, T0 + 24 * 3_600_000)).toEqual([]);
  });
  it("has no progress without a duration", () => {
    expect(timersAt(parseTimers([{ id: 1, triggerTime: T0 + 1000 }], DEV), T0)[0].progress).toBeNull();
  });
});

describe("countdown", () => {
  it("counts in minutes and seconds, with hours when needed", () => {
    expect(countdown(754_000)).toBe("12:34");
    expect(countdown(59_000)).toBe("0:59");
    expect(countdown(3_723_000)).toBe("1:02:03");
    expect(countdown(36_000_000)).toBe("10:00:00");
  });
  it("rounds up, so it shows 0:01 until it is really over", () => {
    expect(countdown(1)).toBe("0:01");
    expect(countdown(1001)).toBe("0:02");
    expect(countdown(0)).toBe("0:00");
    expect(countdown(-5000)).toBe("0:00");
  });
});
