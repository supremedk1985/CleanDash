/**
 * Kitchen timers of the voice assistants (alexa2 adapter).
 *
 * The adapter keeps, per Echo device, `Timer.activeTimerList`: a JSON array of the running timers
 * (`{ id, triggerTime, label, durationMillis }`, times in ms) and `Timer.triggered` (true while a timer rings).
 * It rewrites the list only when Amazon reports a change, so a timer that has run out stays in the list for a while:
 * everything about "how long still" and "is it over" is therefore decided here, against the clock of this browser.
 *
 * The tile appears only while a timer runs or has just finished (like the fireplace tile while the fire burns).
 */
import { computed, ref } from "vue";
import { fetchBulk } from "../compat/iobroker";
import type { FeatureModule } from "./registry";
import { rawConfig } from "../lib/store";

export interface KitchenTimer {
  /** unique across devices */
  key: string;
  device: string;
  label: string;
  /** ms since 1970 */
  endsAt: number;
  /** ms; null when the adapter did not say */
  duration: number | null;
}

export interface TimerView extends KitchenTimer {
  /** ms left, never negative */
  left: number;
  /** 0–1 of the duration that is over; null without a duration */
  progress: number | null;
  done: boolean;
}

/** A finished timer stays visible this long, … */
export const DONE_MS = 60_000;
/** … or up to this long while the device still rings (nobody said "stop"). */
export const RINGING_MS = 10 * 60_000;

/** The device folder, whatever was picked in the settings: the device itself or any datapoint below `.Timer.`. */
export function deviceFolder(id: string | undefined): string {
  const s = (id ?? "").trim();
  const k = s.indexOf(".Timer");
  return k > 0 ? s.slice(0, k) : s.replace(/\.$/, "");
}

/** The adapter's list for one device → timers; anything unreadable is left out. */
export function parseTimers(json: unknown, device: string): KitchenTimer[] {
  let list: unknown = json;
  if (typeof json === "string") {
    try { list = JSON.parse(json || "[]"); } catch { return []; }
  }
  if (!Array.isArray(list)) return [];
  const out: KitchenTimer[] = [];
  list.forEach((e, i) => {
    const end = Number((e as { triggerTime?: unknown })?.triggerTime);
    if (!e || !Number.isFinite(end) || end <= 0) return;
    const d = Number((e as { durationMillis?: unknown }).durationMillis);
    const label = (e as { label?: unknown }).label;
    out.push({
      key: `${device}#${String((e as { id?: unknown }).id ?? i)}`, device,
      label: typeof label === "string" ? label.trim() : "",
      endsAt: end, duration: Number.isFinite(d) && d > 0 ? d : null,
    });
  });
  return out;
}

/**
 * What the tile shows at `now`: running timers, soonest first, and finished ones for a minute — or for as long as the
 * device still rings, at most ten minutes. Older leftovers of the adapter's list are dropped.
 */
export function timersAt(all: KitchenTimer[], now: number, ringing: Record<string, boolean> = {}): TimerView[] {
  return all
    .map((t) => {
      const left = Math.max(0, t.endsAt - now);
      const progress = t.duration ? Math.min(1, Math.max(0, 1 - left / t.duration)) : null;
      return { ...t, left, progress, done: left === 0 };
    })
    .filter((t) => !t.done || now - t.endsAt < (ringing[t.device] ? RINGING_MS : DONE_MS))
    .sort((a, b) => a.endsAt - b.endsAt);
}

/** 754 000 ms → "12:34", 3 723 000 ms → "1:02:03". Rounded up, so a timer shows 0:01 until it is really over. */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

// --- state ------------------------------------------------------------------------------------------------------

interface Device { folder: string; name: string; }

const devices = computed<Device[]>(() =>
  (rawConfig.value.timerDevices ?? [])
    .map((r) => ({ folder: deviceFolder(r?.device), name: (r?.name ?? "").trim() }))
    .filter((d) => d.folder));

export const timerDeviceNames = computed<Record<string, string>>(() => Object.fromEntries(devices.value.map((d) => [d.folder, d.name])));
/** Show the device name next to a timer only when there is more than one device to tell apart. */
export const severalDevices = computed(() => devices.value.length > 1);

const all = ref<KitchenTimer[]>([]);
const ringing = ref<Record<string, boolean>>({});
/** Ticks every second while there is something to count down. */
export const timerNow = ref(Date.now());
let tick: number | undefined;

export const timers = computed<TimerView[]>(() => timersAt(all.value, timerNow.value, ringing.value));
export const timersVisible = computed(() => timers.value.length > 0);

function clockwork() {
  const needed = timersAt(all.value, Date.now(), ringing.value).length > 0;
  if (needed && tick === undefined) tick = window.setInterval(() => { timerNow.value = Date.now(); if (!timers.value.length) clockwork(); }, 1000);
  if (!needed && tick !== undefined) { clearInterval(tick); tick = undefined; }
  timerNow.value = Date.now();
}

async function poll() {
  const ds = devices.value;
  if (!ds.length) return;
  const w = await fetchBulk(ds.flatMap((d) => [`${d.folder}.Timer.activeTimerList`, `${d.folder}.Timer.triggered`]));
  all.value = ds.flatMap((d) => parseTimers(w[`${d.folder}.Timer.activeTimerList`], d.folder));
  ringing.value = Object.fromEntries(ds.map((d) => {
    const v = w[`${d.folder}.Timer.triggered`];
    return [d.folder, v === true || v === "true"];
  }));
  clockwork();
}

export const timersFeature: FeatureModule = { name: "timers", interval: "fast", poll };
