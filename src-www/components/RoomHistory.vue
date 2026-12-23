<script setup lang="ts">
/**
 * The history part of the room window: temperature against the setpoint, humidity in a chart of its own, lowest,
 * highest and mean value of the period. The temperature line starts where the values are, not at zero: half a degree matters.
 */
import { computed, ref, watch } from "vue";
import ChartCanvas from "./ui/ChartCanvas.vue";
import type { Room } from "../lib/config";
import { clock, lang, number1, shortDate, t, weekday } from "../lib/i18n";
import { moment } from "../lib/when";
import { latest } from "../lib/latest";
import { chartBase, chartStyle } from "../lib/chartStyle";
import { extremes, held, meanBetween, usualValue, type Point } from "../lib/series";
import { num } from "../lib/values";
import { values } from "../lib/store";
import { loadRoom, type RoomRecord } from "../features/roomHistory";

const props = defineProps<{ room: Room }>();

const PERIODS = [{ hours: 24, label: "stoveRange24" }, { hours: 168, label: "stoveRangeWeek" }, { hours: 720, label: "stoveRangeMonth" }] as const;
const hours = ref<number>(24);
const to = ref(Date.now());
const from = computed(() => to.value - hours.value * 3_600_000);
const record = ref<RoomRecord | null>(null);
const failed = ref(false);
const loading = ref(false);

const ticket = latest();
async function load() {
  const valid = ticket();
  loading.value = true; failed.value = false;
  const end = Date.now(), h = hours.value;
  try {
    const now = (id?: string) => (id ? num(values[id]) : null);
    const r = await loadRoom(props.room, end - h * 3_600_000, end, { temperature: now(props.room.temperature), setpoint: now(props.room.setpoint), humidity: now(props.room.humidity) });
    if (valid()) { record.value = r; to.value = end; }
  } catch { if (valid()) { failed.value = true; record.value = null; } } finally { if (valid()) loading.value = false; }
}
watch([() => props.room.name, hours], () => { record.value = null; void load(); }, { immediate: true });

const stats = computed(() => {
  const r = record.value;
  if (!r) return [];
  const when = (at: number) => moment(new Date(at), new Date(to.value));
  const out: { label: string; value: string; small?: string }[] = [];
  const e = extremes(r.temperature), mean = meanBetween(r.temperature, from.value, to.value), h = extremes(r.humidity);
  if (e && mean !== null) {
    out.push({ label: t("roomLowest"), value: `${number1(e.low.value)}°`, small: when(e.low.at) }, { label: t("roomHighest"), value: `${number1(e.high.value)}°`, small: when(e.high.at) },
      { label: t("roomMean"), value: `${number1(mean)}°` });
  }
  if (h) out.push({ label: t("humidity"), value: `${Math.round(h.low.value)}–${Math.round(h.high.value)} %` });
  return out;
});

const xy = (s: Point[]) => s.map(([y, x]) => ({ x, y }));
/** full hours for a day, midnights for a week, every fifth one for a month */
const ticks = computed(() => {
  const out: number[] = [];
  const d = new Date(from.value);
  if (hours.value === 24) { d.setMinutes(0, 0, 0); d.setHours(Math.ceil((d.getHours() + 1) / 4) * 4); } else d.setHours(24, 0, 0, 0);
  for (; d.getTime() < to.value; hours.value === 24 ? d.setHours(d.getHours() + 4) : d.setDate(d.getDate() + (hours.value === 168 ? 1 : 5))) out.push(d.getTime());
  return out;
});
function tick(ms: number): string {
  const d = new Date(ms);
  if (hours.value === 24) return clock(d);
  return hours.value === 168 ? `${weekday(d).replace(/\.$/, "")} ${d.getDate()}${lang.value === "de" ? "." : ""}` : shortDate(d).replace(/^\D+/, "");
}
function options(unit: string, digits: number) {
  const c = chartStyle.value, base = chartBase();
  return {
    ...base, parsing: false as const,
    plugins: { ...base.plugins, tooltip: { ...base.plugins.tooltip, callbacks: {
      title: (i: any[]) => (i[0] ? moment(new Date(i[0].parsed.x), new Date(to.value)) : ""),
      label: (x: any) => ` ${x.dataset.label}: ${digits ? number1(x.parsed.y) : Math.round(x.parsed.y)}${unit}`,
    } } },
    scales: {
      x: { type: "linear" as const, min: from.value, max: to.value, grid: { color: c.grid }, border: { display: false },
        afterBuildTicks: (axis: any) => { axis.ticks = ticks.value.map((value) => ({ value })); },
        ticks: { color: c.text, font: { size: 13 }, autoSkip: false, maxRotation: 0, callback: (w: string | number) => tick(Number(w)) } },
      y: { grace: "12%", grid: { color: c.grid }, border: { display: false }, afterFit: (axis: any) => { axis.width = 52; },
        ticks: { color: c.text, font: { size: 13 }, maxTicksLimit: 5, precision: digits ? undefined : 0, callback: (w: string | number) => `${digits ? number1(Number(w)) : Math.round(Number(w))}${unit}` } },
    },
  };
}
/**
 * The axis fits the temperature and the usual setpoint, on whole degrees with even steps; the dips of the setpoint while
 * a window is open leave the chart at the bottom.
 */
const axis = computed(() => {
  const e = extremes(record.value!.temperature)!, s = usualValue(target.value, to.value);
  const low = Math.floor(Math.min(e.low.value, s ?? Infinity) - 0.4), high = Math.ceil(Math.max(e.high.value, s ?? -Infinity) + 0.4);
  const stepSize = high - low <= 5 ? 1 : 2;
  return { min: Math.floor(low / stepSize) * stepSize, max: Math.ceil(high / stepSize) * stepSize, stepSize };
});
/** over a month the daily steps of the setpoint would only hide the temperature */
const target = computed(() => (hours.value > 168 ? [] : record.value?.setpoint ?? []));
const temperatureChart = computed(() => {
  const c = chartStyle.value, r = record.value!, set = target.value;
  const o = options("°", 1);
  const { min, max, stepSize } = axis.value;
  Object.assign(o.scales.y, { min, max, grace: 0, ticks: { ...o.scales.y.ticks, stepSize, maxTicksLimit: 12, callback: (w: string | number) => `${w}°` } });
  return {
    type: "line" as const,
    data: { datasets: [
      { label: t("stoveTemperature"), data: xy(held(r.temperature, to.value)), borderColor: c.series[1], backgroundColor: c.series[1], borderWidth: 2, pointRadius: 0, pointHoverRadius: 4 },
      ...(set.length ? [{ label: t("setpoint"), data: xy([...set, [set[set.length - 1][0], to.value]]), stepped: true, borderColor: c.text, backgroundColor: c.text, borderWidth: 1.5, borderDash: [6, 5], pointRadius: 0, pointHoverRadius: 3 }] : []),
    ] },
    options: { ...o, plugins: { ...o.plugins, legend: { ...o.plugins.legend, display: set.length > 0 } } },
  };
});
const humidityChart = computed(() => {
  const c = chartStyle.value;
  return {
    type: "line" as const,
    data: { datasets: [{ label: t("humidity"), data: xy(held(record.value!.humidity, to.value)), borderColor: c.series[0], backgroundColor: c.series[0], borderWidth: 2, pointRadius: 0, pointHoverRadius: 4 }] },
    options: options(" %", 0),
  };
});
</script>

<template>
  <section class="rh" data-test="room-history">
    <div class="rh-chips">
      <button v-for="p in PERIODS" :key="p.hours" type="button" class="rh-chip" :class="{ 'rh-on': p.hours === hours }" :data-test="`room-period-${p.hours}`" @click="hours = p.hours">{{ t(p.label) }}</button>
    </div>
    <div v-if="record && (record.temperature.length || record.humidity.length)">
      <div class="rh-stats" data-test="room-stats">
        <div v-for="s in stats" :key="s.label"><span>{{ s.label }}</span><b>{{ s.value }}</b><span v-if="s.small">{{ s.small }}</span></div>
      </div>
      <div v-if="record.temperature.length" class="rh-temp"><ChartCanvas :key="`${room.name}-${hours}`" :config="(temperatureChart as any)" /></div>
      <template v-if="record.humidity.length">
        <div class="muted small mt-2">{{ t("humidity") }}</div>
        <div class="rh-hum"><ChartCanvas :key="`${room.name}-${hours}`" :config="(humidityChart as any)" /></div>
      </template>
    </div>
    <div v-else class="rh-wait muted">{{ failed ? t("stoveLoadError") : loading ? t("loading") : t("stoveNoData") }}</div>
  </section>
</template>

<style scoped>
.rh { display: grid; gap: 14px; }
.rh-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.rh-chip { min-height: 40px; padding: 0 16px; border: 0; border-radius: 999px; font-size: 0.95rem; font-weight: 600; cursor: pointer; color: var(--text); background: color-mix(in srgb, var(--muted) 14%, transparent); }
.rh-chip.rh-on { background: var(--brand); color: #fff; }
.rh-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
.rh-stats > div { min-width: 0; padding: 8px 10px; border-radius: 10px; background: color-mix(in srgb, var(--muted) 10%, transparent); }
.rh-stats span { display: block; font-size: 0.875rem; color: var(--muted); font-variant-numeric: tabular-nums; }
.rh-stats b { font-size: 1.15rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
.rh-temp { position: relative; height: 13rem; }
.rh-hum { position: relative; height: 7rem; }
/* as high as the charts, so that nothing below jumps when they arrive */
.rh-wait { display: flex; align-items: center; justify-content: center; height: 26rem; text-align: center; }
@media (max-width: 480px) { .rh-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } .rh-wait { height: 30rem; } }
</style>
