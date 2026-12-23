/**
 * Temperature, setpoint and humidity of a room over time, for the room window — from the history adapter.
 *
 * Whether there is anything to show is asked first, from the datapoint's own settings (`common.custom`): only then does
 * the window offer it. With Homematic IP the room group is shown, but usually the wall thermostat is recorded; the room's
 * setting "history" then names the thermostat's folder (lib/config.ts).
 */
import { history } from "../compat/iobroker";
import type { Room } from "../lib/config";
import { points, since, type Point } from "../lib/series";
import { getSource } from "../lib/store";

/** The settings of a datapoint: is a history adapter recording it? */
export function isRecorded(common: unknown): boolean {
  const custom = (common as { custom?: unknown } | null | undefined)?.custom;
  if (!custom || typeof custom !== "object") return false;
  return Object.entries(custom).some(([adapter, c]) => /^(history|influxdb|sql)\.\d+$/.test(adapter) && (c as { enabled?: unknown } | null)?.enabled !== false && !!c);
}

const known = new Map<string, boolean>();
/** Asked once per room and page. */
export async function hasHistory(room: Room): Promise<boolean> {
  const id = room.log.temperature ?? room.log.humidity;
  if (!id) return false;
  if (!known.has(id)) known.set(id, isRecorded(await getSource().readCommon(id)));
  return known.get(id)!;
}

export interface RoomRecord { temperature: Point[]; setpoint: Point[]; humidity: Point[] }

/** Reads a little further back than asked for: what is recorded only on change has no value at the start of the period. */
const LOOK_BACK = 3 * 86_400_000;

/** `now` holds the current values; one that did not change in the whole time read has held all along. */
export async function loadRoom(room: Room, from: number, to: number, now: Partial<Record<"temperature" | "setpoint" | "humidity", number | null>> = {}): Promise<RoomRecord> {
  const { temperature, setpoint, humidity } = room.log;
  const ids = [temperature, setpoint, humidity].filter((x): x is string => !!x);
  const v = await history(ids, from - LOOK_BACK, to);
  const of = (id: string | undefined, current?: number | null) => (id ? since(points(v[id]), from, current ?? null) : []);
  return { temperature: of(temperature, now.temperature), setpoint: of(setpoint, now.setpoint), humidity: of(humidity, now.humidity) };
}
