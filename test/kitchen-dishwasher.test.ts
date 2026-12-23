import { describe, expect, it } from "vitest";
import { machineInfo, programFacts, programName, runsFromHistory, timeLeft, type Readings } from "../src-www/features/dishwasher";

const S = "BSH.Common.EnumType.OperationState.";
const D = "BSH.Common.EnumType.DoorState.";
const E = "BSH.Common.EnumType.EventPresentState.";
const ECO = "Dishcare.Dishwasher.Program.Eco50";
const at = (h: number, m = 0, d = 22) => new Date(2026, 11, d, h, m).getTime();
/** a state written and last changed at `lc`, perhaps written again at `ts` */
const st = (val: unknown, lc: number, ts = lc) => ({ val, ts, lc });
const TYPICAL = 4 * 3600 + 40 * 60;

/** An evening run as the adapter leaves it behind: started 20:32, switched off at 01:09, read again at 03:11. */
const over: Readings = {
  state: st(`${S}Ready`, at(1, 9, 23), at(3, 11, 23)),
  active: st(ECO, at(18, 44, 8), at(20, 32)),
  selected: st(ECO, at(18, 44, 8), at(3, 11, 23)),
  finished: st(`${E}Off`, at(1, 9, 23)),
  door: st(`${D}Closed`, at(20, 31)),
  connected: st(true, at(3, 11, 23)),
  remaining: st(0, at(3, 11, 23)), progress: st(100, at(3, 11, 23)),
};
const morning = at(7, 0, 23);

describe("state", () => {
  it("reads running, ready and delayed start from the operating state", () => {
    const state = (x: string) => machineInfo({ state: st(S + x, at(12)) }, at(13)).state;
    expect([state("Run"), state("Ready"), state("DelayedStart"), state("Finished"), state("Inactive"), state("Pause"), state("Error")])
      .toEqual(["running", "ready", "delayed", "finished", "off", "paused", "error"]);
  });
  it("survives numbers and missing values", () => {
    expect(machineInfo({ state: st(0, at(12)) }, at(13)).state).toBe("unknown");
    expect(machineInfo({}, at(13))).toMatchObject({ state: "unknown", connected: true, last: null, clean: false, endsAt: null, door: null, supplies: [] });
  });
  it("is connected unless the cloud says otherwise", () => {
    expect(machineInfo({ connected: null }, at(13)).connected).toBe(true);
    expect(machineInfo({ connected: st(false, at(12)) }, at(13)).connected).toBe(false);
  });
});

describe("a running program", () => {
  const running: Readings = { state: st(`${S}Run`, at(20, 32)), active: st(ECO, at(18, 44, 8), at(20, 32)), remaining: st(3600, at(23, 0)), progress: st(78, at(23, 0)) };
  it("counts from the moment the machine reported the time left, not from now", () => {
    const m = machineInfo(running, at(23, 10), TYPICAL);
    expect(m.endsAt).toBe(at(0, 0, 23));
    expect(timeLeft(m.endsAt!, at(23, 10))).toBe("00:50");
    expect(m).toMatchObject({ program: ECO, progress: 78, startedAt: at(20, 32), last: null, clean: false });
  });
  it("does not name a start that cannot be right (program written again after a lost connection)", () => {
    expect(machineInfo({ ...running, active: st(ECO, at(18, 44, 8), at(22, 50)) }, at(23, 10), TYPICAL).startedAt).toBeNull();
  });
  it("has no end while the machine does not know it yet", () => {
    expect(machineInfo({ ...running, remaining: st(0, at(20, 32)) }, at(20, 33)).endsAt).toBeNull();
  });
  it("knows when a delayed start is due", () => {
    const m = machineInfo({ state: st(`${S}DelayedStart`, at(20)), startIn: st(7200, at(20)), active: st(ECO, at(20)) }, at(20, 30));
    expect([m.startsAt, m.program]).toEqual([at(22), ECO]);
  });
});

describe("the last run and clean dishes", () => {
  it("is worked out from the times of the values", () => {
    const m = machineInfo(over, morning, TYPICAL);
    expect(m.last).toEqual({ program: ECO, from: at(20, 32), to: at(1, 9, 23), aborted: false });
    expect(m.clean).toBe(true);
  });
  it("ends 'clean' with the door", () => {
    expect(machineInfo({ ...over, door: st(`${D}Open`, at(6, 50, 23)) }, morning, TYPICAL).clean).toBe(false);
    expect(machineInfo({ ...over, door: st(`${D}Closed`, at(6, 55, 23)) }, morning, TYPICAL).clean).toBe(false);
  });
  it("does not fall for a machine that was unloaded before it was switched off", () => {
    // over at 00:55, door closed again at 01:05, switched off by hand at 01:09
    expect(machineInfo({ ...over, door: st(`${D}Closed`, at(1, 5, 23)) }, morning, TYPICAL).clean).toBe(false);
  });
  it("allows a cup put in during the first hour", () => {
    expect(machineInfo({ ...over, door: st(`${D}Closed`, at(21, 15)) }, morning, TYPICAL).clean).toBe(true);
  });
  it("says nothing about the dishes when the start is unknown", () => {
    // the program was written again at 00:20 after a lost connection: the run would have taken 49 minutes
    const m = machineInfo({ ...over, active: st(ECO, at(18, 44, 8), at(0, 20, 23)) }, morning, TYPICAL);
    expect(m.last).toEqual({ program: ECO, from: null, to: at(1, 9, 23), aborted: false });
    expect(m.clean).toBe(false);
  });
  it("does not call an aborted run clean", () => {
    const m = machineInfo({ ...over, finished: st(`${E}Off`, at(1, 0, 20)), aborted: st(`${E}Off`, at(1, 9, 23)) }, morning, TYPICAL);
    expect(m.last?.aborted).toBe(true);
    expect(m.clean).toBe(false);
  });
  it("knows programs after which nothing is clean", () => {
    for (const p of ["PreRinse", "MachineCare"]) {
      const m = machineInfo({ ...over, active: st(`Dishcare.Dishwasher.Program.${p}`, at(23, 0), at(23, 0)) }, morning);
      expect([m.last?.program.endsWith(p), m.clean]).toEqual([true, false]);
    }
  });
  it("does not take the moment a delayed start was set for the start", () => {
    // set at 18:00 for 20:30: seven hours for a program of 4:40
    const m = machineInfo({ ...over, active: st(ECO, at(18), at(18)) }, morning, TYPICAL);
    expect([m.last?.from, m.last?.to, m.clean]).toEqual([null, at(1, 9, 23), false]);
  });
  it("has no last run when the state changed long after it (switched on without starting)", () => {
    expect(machineInfo({ ...over, finished: null, state: st(`${S}Ready`, at(14, 0, 23)) }, at(15, 0, 23), TYPICAL).last).toBeNull();
  });
});

describe("salt and rinse aid", () => {
  it("shows only what the machine has ever reported, the worse level first", () => {
    const s = (r: Readings) => machineInfo(r, at(12)).supplies;
    expect(s({ saltLow: st(`${E}Off`, at(1)) })).toEqual([{ kind: "salt", level: "ok" }]);
    expect(s({ saltLow: st(`${E}Present`, at(1)), rinseLow: st(`${E}Present`, at(1)), rinseEmpty: st(`${E}Present`, at(1)) }))
      .toEqual([{ kind: "salt", level: "low" }, { kind: "rinse", level: "empty" }]);
    expect(s({ rinseLow: st(`${E}Confirmed`, at(1)) })).toEqual([{ kind: "rinse", level: "low" }]);
  });
});

describe("programs", () => {
  it("takes the adapter's name, otherwise a readable form of the key", () => {
    expect(programName(ECO, { [ECO]: "Eco 50 degrees" })).toBe("Eco 50 degrees");
    expect(["Eco50", "Auto2", "PreRinse", "Intensiv70"].map((k) => programName(`Dishcare.Dishwasher.Program.${k}`))).toEqual(["Eco 50°", "Auto", "Pre Rinse", "Intensiv 70°"]);
  });
  it("compares those with a known duration, shortest first, the care program last", () => {
    const names = { "A.MachineCare": "Care", "A.Eco50": "Eco", "A.Quick65": "Quick", "A.Never": "Never used" };
    const p = "dev.programs.selected.options.";
    const f = programFacts(names, {
      [`${p}Eco50.BSH_Common_Option_RemainingProgramTime`]: 16800, [`${p}Eco50.BSH_Common_Option_EnergyForecast`]: 40,
      [`${p}Quick65.BSH_Common_Option_RemainingProgramTime`]: 3900, [`${p}Quick65.BSH_Common_Option_WaterForecast`]: 55,
      [`${p}MachineCare.BSH_Common_Option_RemainingProgramTime`]: 3000,
    }, "dev");
    expect(f).toEqual([
      { key: "A.Quick65", name: "Quick", seconds: 3900, energy: null, water: 55 },
      { key: "A.Eco50", name: "Eco", seconds: 16800, energy: 40, water: null },
      { key: "A.MachineCare", name: "Care", seconds: 3000, energy: null, water: null },   // looks after the machine: last
    ]);
  });
});

describe("runsFromHistory", () => {
  it("finds single runs, newest first, with pauses inside and without the one still going", () => {
    const r = runsFromHistory([
      [`${S}Ready`, at(8, 0, 20)], [`${S}Run`, at(20, 0, 20)], [`${S}Pause`, at(20, 30, 20)], [`${S}Run`, at(20, 35, 20)], [`${S}Finished`, at(23, 0, 20)], [`${S}Ready`, at(23, 1, 20)],
      [`${S}Run`, at(12, 0, 21)], [`${S}Aborting`, at(12, 40, 21)], [`${S}Ready`, at(12, 41, 21)], [null, at(13, 0, 21)], [`${S}Run`, at(20, 0, 22)],
    ], [["P.Auto2", at(1, 0, 1)], [ECO, at(12, 0, 21) + 900]]);
    expect(r).toEqual([
      { program: ECO, from: at(12, 0, 21), to: at(12, 41, 21), aborted: true },
      { program: "P.Auto2", from: at(20, 0, 20), to: at(23, 0, 20), aborted: false },
    ]);
  });
  it("is empty without a recording", () => { expect(runsFromHistory([], [])).toEqual([]); });
});
