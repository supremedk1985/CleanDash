/**
 * The dishwasher (homeconnect adapter): what the tile shows and what the window behind it adds.
 *
 * Two things the adapter does not say directly are worked out from the times of its values:
 *   - the last run: the program is written when it starts, the operating state changes when it is over;
 *   - "the dishes are clean": the run is over and the door has not been opened. The machine itself switches off a minute
 *     after the end and then only says "ready", which in the kitchen reads like "empty".
 * Both are dropped as soon as they do not fit together (adapter restarted, run aborted): better no statement than a
 * wrong one about clean dishes.
 *
 * Everything that calculates is a pure function, tested in test/kitchen-dishwasher.test.ts.
 */
import { computed, ref } from "vue";
import { fetchBulk, fetchStates, history, type StateInfo } from "../compat/iobroker";
import { getSource, rawConfig } from "../lib/store";
import { isRecorded } from "../lib/recorded";
import { machineState, type MachineState } from "../lib/tiles";
import { num, truthy } from "../lib/values";
import type { FeatureModule } from "./registry";

const HOUR = 3_600_000;

/** Datapoints below the device, as the homeconnect adapter names them. */
const ID = {
  state: "status.BSH_Common_Status_OperationState",
  door: "status.BSH_Common_Status_DoorState",
  connected: "general.connected",
  active: "programs.active.BSH_Common_Root_ActiveProgram",
  selected: "programs.selected.BSH_Common_Root_SelectedProgram",
  progress: "programs.active.options.BSH_Common_Option_ProgramProgress",
  remaining: "programs.active.options.BSH_Common_Option_RemainingProgramTime",
  startIn: "programs.active.options.BSH_Common_Option_StartInRelative",
  finished: "events.BSH_Common_Event_ProgramFinished",
  aborted: "events.BSH_Common_Event_ProgramAborted",
  saltEmpty: "events.Dishcare_Dishwasher_Event_SaltLack",
  saltLow: "events.Dishcare_Dishwasher_Event_SaltNearlyEmpty",
  rinseEmpty: "events.Dishcare_Dishwasher_Event_RinseAidLack",
  rinseLow: "events.Dishcare_Dishwasher_Event_RinseAidNearlyEmpty",
} as const;
type Name = keyof typeof ID;
export type Readings = Partial<Record<Name, StateInfo | null>>;

export type SupplyLevel = "ok" | "low" | "empty";
export interface Supply { kind: "salt" | "rinse"; level: SupplyLevel }

export interface Run {
  /** key of the program, "" = unknown */
  program: string;
  /** null = the start is not known for sure */
  from: number | null;
  to: number;
  aborted: boolean;
}

export interface MachineInfo {
  state: MachineState;
  /** false = the cloud lost the machine: everything else here is old */
  connected: boolean;
  /** key of the running program, or of the selected one while nothing runs; "" = unknown */
  program: string;
  progress: number | null;
  /** end of the running program */
  endsAt: number | null;
  /** when a delayed start is due */
  startsAt: number | null;
  /** start of the running program */
  startedAt: number | null;
  door: "open" | "closed" | null;
  /** last movement of the door */
  doorAt: number | null;
  /** only what the machine has ever reported */
  supplies: Supply[];
  /** the last finished run; null while one is running or when nothing fits together */
  last: Run | null;
  /** the last run is over and the door has not been opened since */
  clean: boolean;
}

export interface ProgramFacts {
  key: string;
  name: string;
  seconds: number;
  /** the machine's own estimate in percent */
  energy: number | null;
  water: number | null;
}

/** "Dishcare.Dishwasher.Program.Eco50" → "Eco50" */
export const shortKey = (key: string) => key.split(".").pop() ?? "";

/** The name the adapter knows ("Eco 50°"), otherwise one made from the key: "Eco50" → "Eco 50°", "PreRinse" → "Pre Rinse". */
export function programName(key: string, names: Record<string, string> = {}): string {
  if (names[key]) return names[key];
  return shortKey(key).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Za-z])(\d{2})$/, "$1 $2°").replace(/(\D)\d$/, "$1");
}

const text = (s: StateInfo | null | undefined) => (typeof s?.val === "string" ? s.val : "");
const isProgram = (v: string) => (v.includes(".") ? v : "");
/** "…EventPresentState.Present"; "Confirmed" was only acknowledged at the machine, nothing was refilled yet */
const present = (s: StateInfo | null | undefined) => /\.(Present|Confirmed)$/.test(text(s));

function supply(kind: Supply["kind"], empty: StateInfo | null | undefined, low: StateInfo | null | undefined): Supply[] {
  if (!empty && !low) return [];
  return [{ kind, level: present(empty) ? "empty" : present(low) ? "low" : "ok" }];
}

/**
 * Does a run from `from` to `to` fit a program that usually takes `typical` ms? After a lost connection the adapter
 * writes the running program again, which would make the run look too short; with a delayed start it writes the program
 * when the start is set, which would make it look too long.
 */
function plausible(from: number, to: number, typical: number | null): boolean {
  const d = to - from;
  if (d < 5 * 60_000 || d > 12 * HOUR) return false;
  return typical === null || (d > typical * 0.6 && d < typical * 1.2);
}

/** Programs after which nothing is clean: rinsing off until later, and looking after the machine itself. */
const NO_WASH = /(PreRinse|MachineCare|SteamFresh)$/;

/** `typical`: how long the active program usually takes, in seconds (null = unknown). */
export function machineInfo(r: Readings, now: number, typical: number | null = null): MachineInfo {
  const state = machineState(r.state?.val);
  const busy = state === "running" || state === "paused";
  const usual = typical !== null && typical > 0 ? typical * 1000 : null;
  const active = isProgram(text(r.active));
  const remaining = num(r.remaining?.val);
  const startIn = num(r.startIn?.val);
  const start = r.active?.ts ?? 0;

  const endsAt = state === "running" && remaining !== null && remaining > 0 ? r.remaining!.ts + remaining * 1000 : null;
  const door = /\.Open$/.test(text(r.door)) ? "open" : /\.(Closed|Locked)$/.test(text(r.door)) ? "closed" : null;

  let last: Run | null = null;
  const over = r.state?.lc ?? 0;
  if ((state === "ready" || state === "finished" || state === "off") && active && start > 0 && over > start && over - start < 12 * HOUR) {
    const near = (s: StateInfo | null | undefined) => (s && s.ts >= start && Math.abs(s.ts - over) < 15 * 60_000 ? s.ts : null);
    const finished = near(r.finished);
    const aborted = finished === null && near(r.aborted) !== null;
    const fits = plausible(start, over, usual);
    // over for sure: the machine said so, or the time fits the program
    if (aborted || finished !== null || fits) last = { program: active, from: fits ? start : null, to: Math.min(over, finished ?? over), aborted };
  }
  // The door may have moved shortly after the start (a cup put in late), but not in the last part of the run or later.
  // Not simply "before the end": the end is only known as "switched off", and that may be after unloading.
  const untouched = !!last && last.from !== null && door === "closed" && r.door!.lc < last.from + (usual !== null ? usual * 0.8 : 10 * 60_000);

  return {
    state,
    // no value says nothing; only an explicit false means the cloud lost the machine
    connected: !r.connected || truthy(r.connected.val),
    program: busy || state === "delayed" || state === "finished" ? active || isProgram(text(r.selected)) : isProgram(text(r.selected)) || active,
    progress: num(r.progress?.val),
    endsAt,
    startsAt: state === "delayed" && startIn !== null && startIn > 0 ? r.startIn!.ts + startIn * 1000 : null,
    startedAt: busy && active && start > 0 && start < now && (endsAt === null || plausible(start, endsAt, usual)) ? start : null,
    door, doorAt: r.door ? r.door.lc : null,
    supplies: [...supply("salt", r.saltEmpty, r.saltLow), ...supply("rinse", r.rinseEmpty, r.rinseLow)],
    last,
    clean: untouched && !last!.aborted && !NO_WASH.test(last!.program),
  };
}

/** Time left as "01:05" (hours:minutes), rounded up so that it never says 00:00 while the machine still runs. */
export function timeLeft(endsAt: number, now: number): string {
  const min = Math.max(0, Math.ceil((endsAt - now) / 60_000));
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/** Looking after the machine itself is no way to get the dishes clean: such programs come last. */
const CARE = /MachineCare/;

/** The programs with a known duration, shortest first. `v` holds the values below the device. */
export function programFacts(names: Record<string, string>, v: Record<string, unknown>, base: string): ProgramFacts[] {
  return Object.keys(names)
    .map((key) => {
      const p = `${base}.programs.selected.options.${shortKey(key)}.BSH_Common_Option_`;
      return { key, name: programName(key, names), seconds: num(v[`${p}RemainingProgramTime`]) ?? 0, energy: num(v[`${p}EnergyForecast`]), water: num(v[`${p}WaterForecast`]) };
    })
    .filter((p) => p.seconds > 0)
    .sort((a, b) => Number(CARE.test(a.key)) - Number(CARE.test(b.key)) || a.seconds - b.seconds);
}

/**
 * Single runs out of the recorded operating state and program: a run begins with "running" and ends with the first state
 * that is neither running nor paused. One that is still going is left out. Newest first.
 */
export function runsFromHistory(states: [unknown, number][], programs: [unknown, number][]): Run[] {
  const s = [...states].filter((p) => typeof p[0] === "string").sort((a, b) => a[1] - b[1]);
  const p = [...programs].filter((x) => typeof x[0] === "string" && x[0]).sort((a, b) => a[1] - b[1]);
  const out: Run[] = [];
  let from: number | null = null;
  let aborted = false;
  for (const [v, at] of s) {
    const state = machineState(v);
    if (state === "running" || state === "paused") { if (from === null) { from = at; aborted = false; } continue; }
    if (from === null) continue;
    // "Aborting" is a state of its own on the way to "ready"
    if (state === "error") { aborted = true; continue; }
    // the program is written within seconds of the start; it stays the same when the next run uses the same one
    const program = String([...p].reverse().find((x) => x[1] <= from! + 2 * 60_000)?.[0] ?? "");
    if (at - from >= 5 * 60_000) out.push({ program, from, to: at, aborted });
    from = null;
  }
  return out.reverse();
}

// --- state ------------------------------------------------------------------------------------------------------

/** The dishwasher from the settings (dishwasherDevice), e.g. homeconnect.0.<haId> */
const base = () => rawConfig.value.dishwasherDevice ?? "";

/** null until the first poll; exported for the tests */
export const readings = ref<Readings | null>(null);
/** Moves on every half minute, so that the time left runs down between two readings. */
const now = ref(Date.now());
if (typeof window !== "undefined") window.setInterval(() => (now.value = Date.now()), 30_000);

export const programNames = ref<Record<string, string>>({});
export const programs = ref<ProgramFacts[]>([]);
export const dishwasherNow = computed(() => now.value);
export const dishwasher = computed<MachineInfo | null>(() => {
  const r = readings.value;
  if (!r) return null;
  const typical = programs.value.find((p) => p.key === r.active?.val)?.seconds ?? null;
  return machineInfo(r, now.value, typical);
});

let programRecorded = false;
/** Names, durations and estimates of the programs: they hardly ever change, so once at the start and for the window. */
export async function loadPrograms(): Promise<void> {
  const b = base();
  if (!b) return;
  const common = (await getSource().readCommon(`${b}.${ID.active}`)) as { states?: Record<string, unknown> } | null;
  programRecorded = isRecorded(common);
  const names = Object.fromEntries(Object.entries(common?.states ?? {}).filter((e): e is [string, string] => typeof e[1] === "string"));
  const ids = Object.keys(names).flatMap((key) =>
    ["RemainingProgramTime", "EnergyForecast", "WaterForecast"].map((o) => `${b}.programs.selected.options.${shortKey(key)}.BSH_Common_Option_${o}`));
  programs.value = programFacts(names, await fetchBulk(ids), b);
  programNames.value = names;
}

/** The runs of the last `days` days, newest first — empty unless the history adapter records state and program. */
export async function loadRuns(days = 30): Promise<Run[]> {
  const b = base();
  if (!b) return [];
  const to = Date.now();
  const v = await history([`${b}.${ID.state}`, `${b}.${ID.active}`], to - days * 24 * HOUR, to);
  let ran = v[`${b}.${ID.active}`] ?? [];
  // recorded only when it changes: nothing in the whole time means that it was always the current one
  const current = readings.value?.active?.val;
  if (!ran.length && programRecorded && typeof current === "string") ran = [[current, 0]];
  return runsFromHistory(v[`${b}.${ID.state}`] ?? [], ran);
}

export async function poll(): Promise<void> {
  const b = base();
  if (!b) return;
  if (!Object.keys(programNames.value).length) await loadPrograms().catch(() => undefined);
  const v = await fetchStates(Object.values(ID).map((x) => `${b}.${x}`));
  readings.value = Object.fromEntries((Object.keys(ID) as Name[]).map((k) => [k, v[`${b}.${ID[k]}`] ?? null]));
  now.value = Date.now();
}

export const dishwasherFeature: FeatureModule = { name: "dishwasher", interval: "slow", poll };
