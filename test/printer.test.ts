import { describe, expect, it } from "vitest";
import { isCool, isHeating, jobName, printerInfo } from "../src-www/features/printer3d";

const NOW = new Date(2026, 11, 23, 14, 0).getTime();
const st = (val: unknown, lc = NOW, ts = lc) => ({ val, ts, lc });
/** all five tools of a multi material unit show the one nozzle there is */
const tools = (actual: number, target: number) => Object.fromEntries([0, 1, 2, 3, 4].flatMap((i) => [[`tools.tool${i}.actualTemperature`, st(actual)], [`tools.tool${i}.targetTemperature`, st(target)]]));
const bed = (actual: number, target: number) => ({ "tools.bed.actualTemperature": st(actual), "tools.bed.targetTemperature": st(target) });

const running = {
  "info.connection": st(true), printing: st(true, NOW - 4_300_000), printer_status: st("Printing"), "printjob.file.name": st("Bracket_v2__0.2mm.gcode"),
  "printjob.progress.completion": st(63), "printjob.progress.printtime": st(4320), "printjob.progress.printtimeLeft": st(2520, NOW - 5000), ...tools(214.8, 215), ...bed(60.1, 60),
};
const over = {
  ...running, printing: st(false, NOW - 3 * 3_600_000), printer_status: st("Operational"), "printjob.progress.completion": st(100),
  "printjob.progress.printtime": st(5315), "printjob.progress.printtimeLeft": st(0), ...tools(18.6, 0), ...bed(17.6, 0),
};

describe("printerInfo", () => {
  it("knows a running print with its end, counted from the last reading", () => {
    expect(printerInfo(running)).toMatchObject({ state: "printing", job: "Bracket v2 0.2mm", progress: 63, elapsed: 4320, endsAt: NOW - 5000 + 2_520_000, doneAt: null });
  });
  it("shows one nozzle when all tools report the same, and each one when they differ", () => {
    expect(printerInfo(running).heaters).toEqual([{ kind: "nozzle", tool: null, actual: 214.8, target: 215 }, { kind: "bed", tool: null, actual: 60.1, target: 60 }]);
    const two = printerInfo({ ...running, "tools.tool1.actualTemperature": st(30), "tools.tool1.targetTemperature": st(0) }).heaters;
    expect(two.filter((h) => h.kind === "nozzle").map((h) => h.tool)).toEqual([1, 2, 3, 4, 5]);
  });
  it("is done with the job at 100 % and nothing running, since the printing stopped", () => {
    const p = printerInfo(over);
    expect(p).toMatchObject({ state: "done", elapsed: 5315, endsAt: null, doneAt: NOW - 3 * 3_600_000 });
    expect(isCool(p)).toBe(true);
    expect(isCool(printerInfo({ ...over, ...bed(55, 0) }))).toBe(false);
  });
  it("believes nothing but the job while OctoPrint does not answer", () => {
    const p = printerInfo({ ...over, "info.connection": st(false), printer_status: st("API not connected") });
    expect(p).toMatchObject({ state: "off", job: "Bracket v2 0.2mm", heaters: [], doneAt: NOW - 3 * 3_600_000 });
    expect(isCool(p)).toBeNull();
    // the power went in the middle of a print: no end, and no claim that it is done
    expect(printerInfo({ ...running, "info.connection": st(false) })).toMatchObject({ state: "off", endsAt: null, doneAt: null, progress: 63 });
  });
  it("understands OctoPrint's other words", () => {
    const state = (s: string, extra = {}) => printerInfo({ ...running, printer_status: st(s), ...extra }).state;
    expect(["Paused", "Pausing", "Cancelling", "Error: heater", "Closed", "Offline", "Resuming", "Offline after error"].map((s) => state(s)))
      .toEqual(["paused", "paused", "stopping", "error", "offline", "offline", "printing", "error"]);
    expect(state("Operational")).toBe("idle");
    expect(state("Operational", { "printjob.file.name": null })).toBe("idle");
  });
  it("survives an empty adapter", () => {
    expect(printerInfo({})).toEqual({ state: "off", job: "", progress: null, elapsed: null, endsAt: null, doneAt: null, heaters: [] });
  });
});

describe("small things", () => {
  it("makes a file name readable", () => {
    expect(["Bracket_v2_petg.gcode", "Cube.bgcode", "plain", null].map(jobName)).toEqual(["Bracket v2 petg", "Cube", "plain", ""]);
  });
  it("knows a heater that is still on its way up", () => {
    const h = (actual: number, target: number) => isHeating({ kind: "bed", tool: null, actual, target });
    expect([h(25, 60), h(58, 60), h(60, 0)]).toEqual([true, false, false]);
  });
});
