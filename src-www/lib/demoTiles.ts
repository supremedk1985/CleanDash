/**
 * Made-up data for the tiles of the demo house that need more than a value or two (see demo.ts): three invented petrol
 * stations and a 3D printer. No real device, station or place.
 */
type History = [unknown, number][];
const MINUTE = 60_000, HOUR = 60 * MINUTE;

// --- petrol stations: prices jump at noon and crumble until the next one, as they do in reality ----------------------
const FUEL = "tankerkoenig.0.stations";
const STATIONS = [
  { name: "Hilltop Fuel", shift: 0, from: 6, to: 22 }, { name: "Lakeside Station", shift: 0.02, from: 5, to: 23 }, { name: "Old Mill Garage", shift: 0.04, from: 7, to: 20 },
];
const KINDS: Record<string, number> = { e10: 1.699, diesel: 1.759, e5: 1.759 };

function fuelPrice(i: number, kind: string, at: number): number {
  const d = new Date(at);
  const sinceNoon = (d.getHours() + d.getMinutes() / 60 + 12) % 24;
  const day = Math.floor((at - d.getTimezoneOffset() * MINUTE) / (24 * HOUR));
  const p = KINDS[kind] + STATIONS[i].shift + 0.03 * Math.sin(day * 0.9) + 0.15 * Math.exp(-sinceNoon / 8);
  return Math.floor(p * 100) / 100 + 0.009;
}
/** Price changes of a day: every 40 minutes while the station is open, only where the price really moves. */
function fuelChanges(i: number, kind: string, from: number, to: number): [number, number][] {
  const s = STATIONS[i], out: [number, number][] = [];
  const d = new Date(from);
  for (let day = new Date(d.getFullYear(), d.getMonth(), d.getDate()); day.getTime() <= to; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
    for (let t = day.getTime() + s.from * HOUR + (3 + i * 5) * MINUTE; t < day.getTime() + s.to * HOUR; t += 40 * MINUTE) {
      const p = fuelPrice(i, kind, t);
      if (t >= from && t <= to && Math.abs((out.at(-1)?.[0] ?? 0) - p) > 0.0005) out.push([p, t]);
    }
  }
  return out;
}
export const DEMO_FUEL_TIMES: Record<string, [number, number]> = {};
export function demoFuel(): Record<string, unknown> {
  const now = Date.now();
  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0);
  const v: Record<string, unknown> = {};
  const set = (id: string, val: unknown, at = now) => { v[`${FUEL}.${id}`] = val; DEMO_FUEL_TIMES[`${FUEL}.${id}`] = [now, at]; };
  STATIONS.forEach((s, i) => {
    const hour = new Date(now).getHours();
    const two = (n: number) => `${String(n).padStart(2, "0")}:00:00`;
    set(`${i}.name`, s.name); set(`${i}.status`, hour >= s.from && hour < s.to ? "open" : "closed"); set(`${i}.wholeDay`, false);
    set(`${i}.openingTimes`, JSON.stringify([{ text: "Mo-Fr", start: two(s.from), end: two(s.to) }, { text: "Sa, So", start: two(s.from + 1), end: two(s.to) }]));
    for (const kind of Object.keys(KINDS)) {
      const c = fuelChanges(i, kind, midnight.getTime() - 24 * HOUR, now);
      const today = c.filter((p) => p[1] >= midnight.getTime());
      const last = c[c.length - 1], before = c[c.length - 2];
      set(`${i}.${kind}.feed`, last[0], last[1]);
      set(`${i}.${kind}.difference`, Math.round((last[0] - before[0]) * 100) / 100, last[1]);
      const low = today.reduce((a, b) => (b[0] < a[0] ? b : a), today[0] ?? [0, now]), high = today.reduce((a, b) => (b[0] > a[0] ? b : a), today[0] ?? [0, now]);
      set(`${i}.${kind}.minmax.feed_min`, low[0], low[1]);
      set(`${i}.${kind}.minmax.feed_max`, high[0], high[1]);
    }
  });
  for (const kind of ["e10", "diesel"]) {
    const best = v[`${FUEL}.0.${kind}.feed`] as number;
    set(`cheapest.${kind}.name`, STATIONS[0].name); set(`cheapest.${kind}.short`, (Math.floor(best * 100) / 100).toFixed(2));
    set(`cheapest.${kind}.difference`, v[`${FUEL}.0.${kind}.difference`]);
  }
  set("lastUpdate", now - 4 * MINUTE);
  return v;
}
function fuelHistory(id: string, from: number, to: number): History | null {
  const m = /^tankerkoenig\.0\.stations\.(\d)\.(e10|e5|diesel)\.feed$/.exec(id);
  return m && STATIONS[Number(m[1])] ? fuelChanges(Number(m[1]), m[2], from, to) : null;
}

// --- the 3D printer: a print that is two thirds done; the "camera" is a drawing -------------------------------------------
const PRINTER = "octoprint.0";
export function demoPrinter(): Record<string, unknown> {
  const heat = (id: string, actual: number, target: number) => ({ [`${PRINTER}.tools.${id}.actualTemperature`]: actual, [`${PRINTER}.tools.${id}.targetTemperature`]: target });
  return {
    [`${PRINTER}.info.connection`]: true, [`${PRINTER}.printing`]: true, [`${PRINTER}.printer_status`]: "Printing",
    [`${PRINTER}.printjob.file.name`]: "Flower_pot_with_saucer_PLA.gcode", [`${PRINTER}.printjob.progress.completion`]: 63,
    [`${PRINTER}.printjob.progress.printtime`]: 4320, [`${PRINTER}.printjob.progress.printtimeLeft`]: 2520, ...heat("tool0", 214.7, 215), ...heat("bed", 60.2, 60),
  };
}
export const DEMO_CAMERA = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 427">
<rect width="640" height="427" fill="#26313a"/><rect y="330" width="640" height="97" fill="#1a2229"/>
<path d="M120 60h26v300h-26zM494 60h26v300h-26z" fill="#4a5a66"/><path d="M110 44h420v26H110z" fill="#5b6d7a"/><path d="M130 150h380v14H130z" fill="#8a9aa6"/>
<path d="M282 132h76v52h-76z" fill="#e8763a"/><path d="M306 184h28l-9 18h-10z" fill="#c9d2d8"/>
<path d="M170 318h300v12H170z" fill="#c2a15a"/><path d="M262 318l-14-92h144l-14 92z" fill="#3aa17e"/><path d="M248 226h144v-8H248z" fill="#48bd95"/><path d="M320 202v16" stroke="#48bd95" stroke-width="3"/></svg>`);

/** Recorded values of these tiles; null = not one of them. */
export function demoTileHistory(id: string, from: number, to: number): History | null {
  return fuelHistory(id, from, to);
}
