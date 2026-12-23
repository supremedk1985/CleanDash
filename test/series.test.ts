import { describe, expect, it } from "vitest";
import { extremes, held, meanBetween, points, since, usualValue, type Point } from "../src-www/lib/series";
import { isRecorded } from "../src-www/features/roomHistory";
import { buildConfig } from "../src-www/lib/config";

const M = 60_000;

describe("values that hold until the next one", () => {
  const s: Point[] = [[20, 0], [19, 60 * M], [21, 90 * M]];
  it("reads numbers in order of time and nothing else", () => {
    expect(points([[21, 5], [null, 1], [19.5, 2], ["x", 3], [NaN, 4]])).toEqual([[19.5, 2], [21, 5]]);
    expect(points(undefined)).toEqual([]);
  });
  it("weights the mean with the time a value held", () => {
    expect(meanBetween(s, 0, 120 * M)).toBeCloseTo((20 * 60 + 19 * 30 + 21 * 30) / 120, 10);
    expect(meanBetween(s, 70 * M, 80 * M)).toBe(19);
    expect(meanBetween([], 0, M)).toBeNull();
  });
  it("finds the lowest and highest value with the time it was first reached", () => {
    expect(extremes([...s, [19, 100 * M]])).toEqual({ low: { value: 19, at: 60 * M }, high: { value: 21, at: 90 * M } });
    expect(extremes([])).toBeNull();
  });
  it("starts a period with the value that still held then", () => {
    expect(since(s, 70 * M)).toEqual([[19, 70 * M], [21, 90 * M]]);
    expect(since(s, -M)).toEqual(s);
    expect(since([], 5, 17)).toEqual([[17, 5]]);                 // nothing changed: the current value held all along
    expect(since([], 5)).toEqual([]);
    expect(since([[17, 9]], 5, 17)).toEqual([[17, 9]]);          // before the first change nobody knows
  });
  it("is not led astray by short dips when asked for the usual value", () => {
    expect(usualValue([[19, 0], [12, 100 * M], [19, 110 * M], [17.5, 300 * M]], 360 * M)).toBe(19);
    expect(usualValue([], 5)).toBeNull();
  });
  it("draws a long hold flat instead of as a slope, up to the end", () => {
    expect(held(s, 120 * M)).toEqual([[20, 0], [20, 50 * M], [19, 60 * M], [21, 90 * M], [21, 120 * M]]);
    expect(held([], 5)).toEqual([]);
  });
});

describe("what a room has on record", () => {
  it("asks the datapoint's own settings", () => {
    expect(isRecorded({ custom: { "history.0": { enabled: true } } })).toBe(true);
    expect(isRecorded({ custom: { "influxdb.1": {} } })).toBe(true);
    expect(isRecorded({ custom: { "history.0": { enabled: false } } })).toBe(false);
    expect(isRecorded({ custom: { "alias.0": { enabled: true } } })).toBe(false);
    for (const c of [null, undefined, {}, { custom: null }]) expect(isRecorded(c)).toBe(false);
  });
  const room = (history?: string) => buildConfig({ rooms: [{ name: "Bath", temperature: "ip.0.groups.g1.actualTemperature", setpoint: "ip.0.groups.g1.setPointTemperature", humidity: "ip.0.groups.g1.humidity", history }] }).rooms[0].log;
  it("is what is shown unless the settings name another device", () => {
    expect(room()).toEqual({ temperature: "ip.0.groups.g1.actualTemperature", setpoint: "ip.0.groups.g1.setPointTemperature", humidity: "ip.0.groups.g1.humidity" });
  });
  it("takes the datapoints of the same name from that device, picked as its folder or as any of them", () => {
    const wall = { temperature: "ip.0.devices.w.channels.1.actualTemperature", setpoint: "ip.0.devices.w.channels.1.setPointTemperature", humidity: "ip.0.devices.w.channels.1.humidity" };
    expect(room("ip.0.devices.w.channels.1")).toEqual(wall);
    expect(room("ip.0.devices.w.channels.1.humidity")).toEqual(wall);
  });
  it("has nothing for a room without a sensor", () => {
    expect(buildConfig({ rooms: [{ name: "Hall", history: "x.y" }] }).rooms[0].log).toEqual({ temperature: undefined, setpoint: undefined, humidity: undefined });
  });
});
