/**
 * speedtest.ts
 * ------------
 * Wie schnell die Internetleitung zuletzt war.
 *
 * Die Zahlen kommen NICHT aus ioBroker, sondern aus einer JSON-Datei, die ein
 * eigenes Messskript schreibt (speedtestUrl, Format im README). Bei einem
 * Ausfall sieht man den letzten Stand statt nichts.
 *
 * WAS DIE ZAHL NICHT IST: ein Beweis über den Anschluss. Läuft gerade ein
 * großer Download, eine Sicherung übers Netz oder ein Videoabend, misst der
 * Test das mit. Deshalb zeigt die Kachel neben dem letzten Wert auch den
 * Mittelwert der letzten Messungen -- eine einzelne schwache Zahl sagt wenig.
 */
import { ref } from "vue";
import type { FeatureModule } from "./registry";
import { rawConfig } from "../lib/store";

/** JSON written by a measuring script of your own (speedtestUrl); empty means: no tile */
const SPEEDTEST_URL = () => rawConfig.value.speedtestUrl ?? "";

export interface Messung {
  wann: string;
  runter: number;
  hoch: number;
  ping: number;
  jitter?: number;
  server?: string;
}

export interface Speedtest {
  ok: boolean;
  stand: Date | null;
  runter: number;
  hoch: number;
  ping: number;
  jitter: number;
  server: string;
  mittelRunter: number;
  verlauf: Messung[];
  /** Erreichbar? Wie beim ioBroker-Banner: lieber sichtbar alt als unsichtbar falsch. */
  erreichbar: boolean;
}

export const speedtest = ref<Speedtest>({
  ok: false, stand: null, runter: 0, hoch: 0, ping: 0, jitter: 0,
  server: "", mittelRunter: 0, verlauf: [], erreichbar: true,
});

/**
 * Wie die Geschwindigkeit einzuordnen ist.
 *
 * Kein fester Sollwert im Code: Was „gut" ist, hängt am Vertrag. Gemessen wird
 * deshalb gegen den eigenen Mittelwert der letzten Tage -- ein Einbruch auf die
 * Hälfte fällt so auf, ohne dass jemand eine Zahl pflegen muss.
 */
export type Urteil = "gut" | "schwach" | "schlecht";
export function urteil(runter: number, mittel: number): Urteil {
  if (!mittel || !runter) return "gut";
  const anteil = runter / mittel;
  if (anteil < 0.4) return "schlecht";
  if (anteil < 0.7) return "schwach";
  return "gut";
}
export function bewertung(s: Speedtest): Urteil { return urteil(s.runter, s.mittelRunter); }

/** The tile draws this many bars, however long the history in the file is. */
export const TILE_BARS = 12;

// --- the window behind the tile ---------------------------------------------------------------------------------------

/** Measurements with a readable time, oldest first; a failed one (0 down) is left out. */
export function usable(verlauf: Messung[]): (Messung & { at: number })[] {
  return verlauf
    .map((m) => ({ ...m, at: new Date(m.wann).getTime() }))
    .filter((m) => Number.isFinite(m.at) && m.runter > 0)
    .sort((a, b) => a.at - b.at);
}

export interface Summary { down: number; up: number; ping: number; fastest: Messung & { at: number }; slowest: Messung & { at: number } }
const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
function median(x: number[]): number {
  const s = [...x].sort((a, b) => a - b), k = s.length >> 1;
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
}
/** Means of the period and its extremes. The ping is the median: one hiccup of 100 ms says nothing about the line. */
export function summary(m: ReturnType<typeof usable>): Summary | null {
  if (!m.length) return null;
  const byDown = [...m].sort((a, b) => a.runter - b.runter);
  return { down: mean(m.map((x) => x.runter)), up: mean(m.map((x) => x.hoch)), ping: median(m.map((x) => x.ping)), fastest: byDown[byDown.length - 1], slowest: byDown[0] };
}

export interface TimeOfDay { time: string; down: number; up: number; count: number }
/**
 * The mean per time of day, when the script always measures at the same times: is the evening slower? Needs at least two
 * such times with three measurements each; a single measurement in between is left out.
 */
export function byTimeOfDay(m: ReturnType<typeof usable>): TimeOfDay[] {
  const groups = new Map<number, typeof m>();
  for (const x of m) {
    const h = new Date(x.at).getHours();
    groups.set(h, [...(groups.get(h) ?? []), x]);
  }
  const out = [...groups.entries()].filter(([, g]) => g.length >= 3).sort((a, b) => a[0] - b[0]).map(([h, g]) => ({
    time: `${String(h).padStart(2, "0")}:${String(Math.round(median(g.map((x) => new Date(x.at).getMinutes())))).padStart(2, "0")}`,
    down: mean(g.map((x) => x.runter)), up: mean(g.map((x) => x.hoch)), count: g.length,
  }));
  return out.length >= 2 && out.length <= 6 ? out : [];
}

export async function poll(): Promise<void> {
  try {
    if (!SPEEDTEST_URL()) return;
    const antwort = await fetch(SPEEDTEST_URL(), { cache: "no-store" });
    if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
    const d = await antwort.json();
    speedtest.value = {
      ok: d.ok !== false,
      stand: d.stand ? new Date(d.stand) : null,
      runter: d.runter ?? 0,
      hoch: d.hoch ?? 0,
      ping: d.ping ?? 0,
      jitter: d.jitter ?? 0,
      server: d.server ?? "",
      mittelRunter: d.mittel_runter ?? 0,
      verlauf: d.verlauf ?? [],
      erreichbar: true,
    };
  } catch {
    speedtest.value = { ...speedtest.value, erreichbar: false };
  }
}

export const speedtestFeature: FeatureModule = { name: "speedtest", interval: "slow", poll };
