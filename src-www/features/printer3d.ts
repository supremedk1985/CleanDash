/**
 * The 3D printer (octoprint adapter): what it does, when it will be done, how hot it is, and whether one can reach in
 * after a print without burning one's fingers.
 *
 * Quirks of the adapter: while OctoPrint is not reachable every value stays as it was, so nothing but the connection may
 * be believed then; after a print the finished job stays selected with 100 %. The amount of filament is left out: the
 * adapter only passes on that of the first tool, which is too little for prints in several colours.
 *
 * Everything that calculates is a pure function, tested in test/printer.test.ts.
 */
import { computed, ref } from "vue";
import { fetchStates, type StateInfo } from "../compat/iobroker";
import type { FeatureModule } from "./registry";
import { rawConfig } from "../lib/store";
import { num } from "../lib/values";

/** "off" = OctoPrint does not answer (switched off), "offline" = it runs but has no contact to the printer */
export type PrintState = "off" | "offline" | "printing" | "paused" | "stopping" | "error" | "done" | "idle";

export interface Heater {
  kind: "nozzle" | "bed";
  /** number of the tool when there are several with different temperatures, else null */
  tool: number | null;
  actual: number;
  /** 0 = switched off */
  target: number;
}

export interface PrinterInfo {
  state: PrintState;
  /** name of the job without its extension, "" = none selected */
  job: string;
  /** percent */
  progress: number | null;
  /** seconds printed so far, or in total when done */
  elapsed: number | null;
  /** expected end of the running print */
  endsAt: number | null;
  /** end of the last print */
  doneAt: number | null;
  heaters: Heater[];
}

const TOOLS = 5;
const FIELDS = ["info.connection", "printing", "printer_status", "printjob.file.name", "printjob.progress.completion", "printjob.progress.printtime",
  "printjob.progress.printtimeLeft", ...["bed", ...Array.from({ length: TOOLS }, (_, i) => `tool${i}`)].flatMap((x) => [`tools.${x}.actualTemperature`, `tools.${x}.targetTemperature`])];

/** Below this nobody burns their fingers, and a part comes off the plate by itself. */
export const COOL_C = 40;

/** "Bracket_v2_0.2mm.gcode" → "Bracket v2 0.2mm" */
export function jobName(file: unknown): string {
  return typeof file === "string" ? file.replace(/\.(gcode|gco|g|bgcode)$/i, "").replace(/_+/g, " ").trim() : "";
}

/** The word OctoPrint has for its state, reduced to what matters here. */
function printState(status: string, progress: number | null, job: string): PrintState {
  if (/^(Pausing|Paused)/.test(status)) return "paused";
  if (/^Cancelling/.test(status)) return "stopping";
  if (/^(Printing|Starting|Sending|Resuming|Finishing|Transferring)/.test(status)) return "printing";
  if (/^(Error|Offline after error|Closed with error)/.test(status)) return "error";
  if (/^Operational/.test(status)) return job && progress !== null && progress >= 100 ? "done" : "idle";
  return "offline";
}

export function printerInfo(v: Record<string, StateInfo | null>): PrinterInfo {
  const n = (id: string) => num(v[id]?.val);
  const job = jobName(v["printjob.file.name"]?.val);
  const progress = job ? n("printjob.progress.completion") : null;
  const on = v["info.connection"]?.val === true;
  const state = on ? printState(String(v["printer_status"]?.val ?? ""), progress, job) : "off";
  const left = n("printjob.progress.printtimeLeft");
  const elapsed = n("printjob.progress.printtime");

  const heater = (id: string, kind: Heater["kind"], tool: number | null): Heater[] => {
    const actual = n(`tools.${id}.actualTemperature`);
    return actual === null ? [] : [{ kind, tool, actual, target: n(`tools.${id}.targetTemperature`) ?? 0 }];
  };
  let nozzles = Array.from({ length: TOOLS }, (_, i) => heater(`tool${i}`, "nozzle", i + 1)).flat();
  // several tools that share one nozzle (multi material unit) report the same numbers: one is enough
  if (nozzles.every((x) => x.actual === nozzles[0].actual && x.target === nozzles[0].target)) nozzles = nozzles.slice(0, 1).map((x) => ({ ...x, tool: null }));

  const over = progress !== null && progress >= 100 && v["printing"]?.val === false;
  return {
    state, job, progress,
    elapsed: job && elapsed !== null && elapsed > 0 ? elapsed : null,
    endsAt: state === "printing" && left !== null && left > 0 ? v["printjob.progress.printtimeLeft"]!.ts + left * 1000 : null,
    doneAt: over ? v["printing"]!.lc : null,
    // without OctoPrint the last temperatures are old
    heaters: on && state !== "offline" ? [...nozzles, ...heater("bed", "bed", null)] : [],
  };
}

/** Everything cool enough to touch; null = no temperatures known. */
export function isCool(p: PrinterInfo): boolean | null {
  return p.heaters.length ? p.heaters.every((h) => h.actual <= COOL_C) : null;
}
export function isHeating(h: Heater): boolean { return h.target > 0 && h.actual < h.target - 3; }

// --- state ----------------------------------------------------------------------------------------------------------

const readings = ref<Record<string, StateInfo | null>>({});
export const printer = computed<PrinterInfo>(() => printerInfo(readings.value));
/** a running print moves the tile up (App.vue) */
export const printing = computed(() => printer.value.state === "printing");

/** The octoprint instance from the settings */
const inst = () => (rawConfig.value.printerInstance ?? "").replace(/^system\.adapter\./, "");

export async function poll() {
  const p = inst();
  if (!p) return;
  const v = await fetchStates(FIELDS.map((x) => `${p}.${x}`));
  readings.value = Object.fromEntries(FIELDS.map((x) => [x, v[`${p}.${x}`] ?? null]));
}

export const printer3dFeature: FeatureModule = { name: "printer3d", interval: "slow", poll };
