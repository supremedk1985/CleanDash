/**
 * Temperature, setpoint and humidity of a room over time, for the room window — from the history adapter.
 *
 * Whether there is anything to show is asked first, from the datapoint's own settings (`common.custom`): only then does
 * the window offer it. With Homematic IP the room group is shown, but usually the wall thermostat is recorded; the room's
 * setting "history" then names the thermostat's folder (lib/config.ts).
 */
import { history } from "../compat/iobroker";
import type { Room } from "../lib/config";
import { isRecorded } from "../lib/recorded";
import { points, since, type Point } from "../lib/series";
import { getSource } from "../lib/store";

const known = new Map<string, boolean>();
/** Asked once per datapoint and page. */
async function recorded(id: string | undefined): Promise<boolean> {
  if (!id) return false;
  if (!known.has(id)) known.set(id, isRecorded(await getSource().readCommon(id)));
  return known.get(id)!;
}
/** Is the temperature or the humidity of this room on record? */
export async function hasHistory(room: Room): Promise<boolean> {
  return (await recorded(room.log.temperature)) || (await recorded(room.log.humidity));
}

type Kind = "temperature" | "setpoint" | "humidity";
export type RoomRecord = Record<Kind, Point[]>;

/** Reads a little further back than asked for: what is recorded only on change has no value at the start of the period. */
const LOOK_BACK = 3 * 86_400_000;

/**
 * `now` holds the current values: one that is recorded and did not change in the whole time read has held all along. For
 * one that is not recorded nobody knows, so it stays empty.
 */
export async function loadRoom(room: Room, from: number, to: number, now: Partial<Record<Kind, number | null>> = {}): Promise<RoomRecord> {
  const kinds: Kind[] = ["temperature", "setpoint", "humidity"];
  const on = (await Promise.all(kinds.map(async (k) => ((await recorded(room.log[k])) ? [k] : [])))).flat();
  const v = await history(on.map((k) => room.log[k]!), from - LOOK_BACK, to);
  const out: RoomRecord = { temperature: [], setpoint: [], humidity: [] };
  for (const k of on) out[k] = since(points(v[room.log[k]!]), from, now[k] ?? null);
  return out;
}
