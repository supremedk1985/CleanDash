<script setup lang="ts">
/**
 * Window behind the fuel tile: every station with price, last change, opening hours and where the price stands between
 * today's low and high; what a tank costs now and at the low. When the history adapter records the prices: their
 * course over a week or four, and the hour that is usually cheapest (features/fuel.ts).
 */
import { computed, ref, watch } from "vue";
import Modal from "../ui/Modal.vue";
import ChartCanvas from "../ui/ChartCanvas.vue";
import PumpPrice from "./PumpPrice.vue";
import { clock, lang, price, shortDate, t, upTo1, weekday } from "../../lib/i18n";
import { moment } from "../../lib/when";
import { latest } from "../../lib/latest";
import { chartBase, chartStyle } from "../../lib/chartStyle";
import {
  bestHour, cents, dailyRanges, dayRange, FUEL_KINDS, FUEL_NAME, fuelStand, hourProfile, loadPrices, loadStations, lowestOf, priceParts, ranking, stations,
  type FuelKind, type PricePoint, type Station, type StationFuel,
} from "../../features/fuel";

const visible = defineModel<boolean>("visible", { default: false });
const kind = defineModel<FuelKind>("kind", { default: "e10" });

const LITRES = 50;
const WEEKS = 4;
const now = ref(new Date());
const failed = ref(false);
const recorded = ref<{ station: string; points: PricePoint[] }[]>([]);
const days = ref<7 | 28>(7);

const kinds = computed(() => FUEL_KINDS.filter((k) => stations.value.some((s) => s.fuels[k])));
const list = computed(() => ranking(stations.value, kind.value));
const range = computed(() => dayRange(stations.value, kind.value));
const best = computed(() => list.value[0]?.fuels[kind.value] ?? null);
/** nobody sells right now: then the price is the last one, not the current one */
const shut = computed(() => list.value.length > 0 && list.value.every((s) => s.open === false));
const above = computed(() => (best.value && range.value ? cents(best.value.price, range.value.low.price) : 0));

const ticket = latest();
async function loadRecord() {
  const valid = ticket();
  recorded.value = [];
  try {
    const r = await loadPrices(kind.value, WEEKS * 7);
    if (valid()) recorded.value = r;
  } catch { /* no history adapter: the window simply has no course */ }
}
watch([visible, kind], async ([open], [before]) => {
  if (!open) return;
  if (!before) {
    now.value = new Date();
    failed.value = false;
    try { await loadStations(true); } catch { failed.value = !stations.value.length; }
  }
  await loadRecord();
});

/** Where the price stands between today's low (0) and high (1). */
function place(f: StationFuel): number | null {
  if (!f.low || !f.high || f.high.price <= f.low.price) return null;
  return Math.max(0, Math.min(1, (f.price - f.low.price) / (f.high.price - f.low.price)));
}
function change(f: StationFuel): string {
  const c = cents(f.change, 0);
  const n = c === 0 ? "±0" : c > 0 ? `+${c}` : `−${-c}`;
  return t("fuelChange", { n, time: moment(new Date(f.since), now.value) });
}
function hours(s: Station): string[] {
  return s.allDay ? [t("fuelAllDay")] : s.hours.map((h) => `${h.days} ${h.from}–${h.to}`.trim());
}
const euro = (x: number) => `${price(x)} €`;

// --- course of the prices ---------------------------------------------------------------------------------------------
const loc = () => (lang.value === "de" ? "de-DE" : "en-GB");
const start = computed(() => now.value.getTime() - days.value * 86_400_000);
/** a line per station; the price holds until the next change, so it is drawn as steps and carried on to now */
const lines = computed(() => recorded.value.map((r) => {
  const before = [...r.points].reverse().find((p) => p[1] <= start.value);
  const inside = r.points.filter((p) => p[1] > start.value);
  const pts = [...(before ? [[before[0], start.value] as PricePoint] : []), ...inside];
  if (pts.length) pts.push([pts[pts.length - 1][0], now.value.getTime()]);
  return { station: r.station, data: pts.map(([y, x]) => ({ x, y })) };
}).filter((l) => l.data.length > 1));

/** "Do 17." / "Thu 17" */
const weekdayTick = (ms: number) => { const d = new Date(ms); return `${weekday(d).replace(/\.$/, "")} ${d.getDate()}${lang.value === "de" ? "." : ""}`; };

/** a week: every change of every station */
const course = computed(() => {
  const c = chartStyle.value, base = chartBase();
  const midnights: number[] = [];
  const d = new Date(start.value); d.setHours(24, 0, 0, 0);
  for (; d.getTime() < now.value.getTime(); d.setDate(d.getDate() + 1)) midnights.push(d.getTime());
  return {
    type: "line" as const,
    data: { datasets: lines.value.map((l, i) => ({ label: l.station, data: l.data, stepped: true, borderColor: c.series[i % c.series.length], backgroundColor: c.series[i % c.series.length], borderWidth: 2, pointRadius: 0, pointHoverRadius: 4 })) },
    options: {
      ...base, parsing: false as const,
      plugins: {
        legend: { ...base.plugins.legend, display: lines.value.length > 1 },
        tooltip: { ...base.plugins.tooltip, callbacks: {
          title: (i: any[]) => (i[0] ? new Date(i[0].parsed.x).toLocaleString(loc(), { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : ""),
          label: (x: any) => ` ${x.dataset.label}: ${price(priceParts(x.parsed.y)[0])} €`,
        } },
      },
      scales: {
        x: { type: "linear" as const, min: start.value, max: now.value.getTime(), grid: { color: c.grid }, border: { display: false },
          afterBuildTicks: (axis: any) => { axis.ticks = midnights.map((value) => ({ value })); },
          ticks: { color: c.text, font: { size: 13 }, autoSkip: false, maxRotation: 0, callback: (w: string | number) => weekdayTick(Number(w)) } },
        y: { grid: { color: c.grid }, border: { display: false }, grace: "8%", ticks: { color: c.text, font: { size: 13 }, maxTicksLimit: 6, callback: (w: string | number) => price(Number(w)) } },
      },
    },
  };
});

/** four weeks: one bar per day from its lowest to its highest price — every single change would be a thicket */
const spans = computed(() => dailyRanges(recorded.value.map((r) => r.points), WEEKS * 7, now.value));
const month = computed(() => {
  const c = chartStyle.value, base = chartBase();
  return {
    type: "bar" as const,
    data: { labels: spans.value.map((x) => x.day), datasets: [{ data: spans.value.map((x) => [x.low, x.high]), backgroundColor: c.series[0], borderRadius: 4, borderSkipped: false, maxBarThickness: 18, categoryPercentage: 0.9, barPercentage: 0.8 }] },
    options: {
      ...base,
      plugins: { ...base.plugins, tooltip: { ...base.plugins.tooltip, displayColors: false, callbacks: {
        title: (i: any[]) => (i[0] ? shortDate(new Date(spans.value[i[0].dataIndex].day)) : ""),
        label: (x: any) => { const r = spans.value[x.dataIndex]; return `${price(priceParts(r.low)[0])} – ${price(priceParts(r.high)[0])} €`; },
      } } },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: c.text, font: { size: 13 }, maxRotation: 0, autoSkip: true, autoSkipPadding: 14, callback: (_: unknown, i: number) => shortDate(new Date(spans.value[i].day)).replace(/^\D+/, "") } },
        y: { beginAtZero: false, grace: "10%", grid: { color: c.grid }, border: { display: false }, ticks: { color: c.text, font: { size: 13 }, maxTicksLimit: 6, callback: (w: string | number) => price(Number(w)) } },
      },
    },
  };
});

const profile = computed(() => hourProfile(lowestOf(recorded.value.map((r) => r.points)), now.value));
const cheapest = computed(() => bestHour(profile.value));
const profileChart = computed(() => {
  const c = chartStyle.value, base = chartBase();
  return {
    type: "bar" as const,
    data: { labels: profile.value.map((p) => String(p.hour)), datasets: [{ data: profile.value.map((p) => p.cents), backgroundColor: profile.value.map((p) => (p.hour === cheapest.value?.hour ? c.good : c.quiet)), borderRadius: 4, maxBarThickness: 24, categoryPercentage: 0.9, barPercentage: 0.9 }] },
    options: {
      ...base,
      plugins: { ...base.plugins, tooltip: { ...base.plugins.tooltip, usePointStyle: false, displayColors: false, callbacks: {
        title: (i: any[]) => (i[0] ? t("fuelHour", { from: profile.value[i[0].dataIndex].hour, to: profile.value[i[0].dataIndex].hour + 1 }) : ""),
        label: (x: any) => t(x.parsed.y < 0 ? "fuelBelow" : "fuelAbove", { n: upTo1(Math.abs(x.parsed.y)) }),
      } } },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: c.text, font: { size: 13 }, maxRotation: 0 } },
        y: { grid: { color: c.grid }, border: { display: false }, ticks: { color: c.text, font: { size: 13 }, maxTicksLimit: 4, callback: (w: string | number) => `${upTo1(Number(w))} ct` } },
      },
    },
  };
});
</script>

<template>
  <Modal v-model:visible="visible" :title="t('tileFuel')" width="66rem" data-test="fuel-dialog">
    <div v-if="kinds.length > 1" class="tabs" role="tablist">
      <button v-for="k in kinds" :key="k" type="button" role="tab" class="tab" :class="{ active: k === kind }" :aria-selected="k === kind" :data-test="`fuel-tab-${k}`" @click="kind = k">{{ FUEL_NAME[k] }}</button>
    </div>
    <p v-if="!list.length" class="fuel-note" data-test="fuel-none">{{ failed ? t("fuelError") : t("fuelNone") }}</p>

    <div v-else class="fuel-body">
      <div class="fuel-stations">
        <div v-for="s in list" :key="s.index" class="fuel-station" :class="{ 'fuel-shut': s.open === false }" data-test="fuel-station">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="fuel-name">{{ s.name }}</div>
              <div class="fuel-note">{{ change(s.fuels[kind]!) }}</div>
            </div>
            <PumpPrice class="fuel-price" :value="s.fuels[kind]!.price" />
          </div>
          <div v-if="place(s.fuels[kind]!) !== null" class="fuel-range" data-test="fuel-range">
            <div class="fuel-track"><span class="fuel-mark" :style="{ left: `${place(s.fuels[kind]!)! * 100}%` }"></span></div>
            <div class="flex justify-between gap-3">
              <span><PumpPrice :value="s.fuels[kind]!.low!.price" /> · {{ clock(new Date(s.fuels[kind]!.low!.at)) }}</span>
              <span><PumpPrice :value="s.fuels[kind]!.high!.price" /> · {{ clock(new Date(s.fuels[kind]!.high!.at)) }}</span>
            </div>
          </div>
          <div class="fuel-hours"><span v-if="s.open !== null" class="fuel-state" :class="s.open ? 'fuel-open' : 'fuel-closed'">{{ t(s.open ? "fuelOpen" : "fuelClosed") }}</span> <template v-for="(h, i) in hours(s)" :key="h">{{ i ? " · " : "" }}<span class="whitespace-nowrap">{{ h }}</span></template></div>
        </div>
      </div>

      <div class="fuel-today" data-test="fuel-today">
        <template v-if="range && best">
          <h3 class="fuel-heading">{{ t("today") }}</h3>
          <p class="fuel-sentence">{{ shut ? t("fuelShut", { n: above }) : above > 0 ? t("fuelAboveLow", { n: above }) : t("fuelAtLow") }}</p>
          <dl class="fuel-facts">
            <dt>{{ t("fuelLow") }}</dt><dd><PumpPrice :value="range.low.price" /> <small>{{ clock(new Date(range.low.at)) }} · {{ range.low.station }}</small></dd>
            <dt>{{ t("fuelHigh") }}</dt><dd><PumpPrice :value="range.high.price" /> <small>{{ clock(new Date(range.high.at)) }} · {{ range.high.station }}</small></dd>
          </dl>
          <h3 class="fuel-heading mt-4">{{ t("fuelTank", { n: LITRES }) }}</h3>
          <dl class="fuel-facts">
            <dt>{{ t(shut ? "fuelLatest" : "fuelNow") }}</dt><dd>{{ euro(best.price * LITRES) }}</dd>
            <template v-if="above > 0"><dt>{{ t("fuelAtLowShort") }}</dt><dd>{{ euro(range.low.price * LITRES) }}</dd></template>
          </dl>
        </template>
        <p v-else class="fuel-note">{{ t("fuelNoToday") }}</p>
      </div>
    </div>

    <section v-if="lines.length" data-test="fuel-course">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h3 class="fuel-heading">{{ t("fuelCourse") }}</h3>
        <div class="flex gap-2">
          <button v-for="d in ([7, 28] as const)" :key="d" type="button" class="fuel-chip" :class="{ 'fuel-chip-on': d === days }" @click="days = d">{{ t(d === 7 ? "fuelWeek" : "fuelMonth") }}</button>
        </div>
      </div>
      <div class="relative h-52"><ChartCanvas :key="`${kind}-${days}`" :config="((days === 7 ? course : month) as any)" /></div>
      <p v-if="days !== 7" class="fuel-note">{{ t("fuelMonthNote") }}</p>
      <template v-if="profile.length">
        <h3 class="fuel-heading mt-5 mb-2" data-test="fuel-best">{{ cheapest ? t("fuelBest", { from: cheapest.hour, to: cheapest.hour + 1, n: upTo1(-cheapest.cents) }) : t("fuelNoBest") }}</h3>
        <div class="relative h-36"><ChartCanvas :key="kind" :config="(profileChart as any)" /></div>
        <p class="fuel-note">{{ t("fuelProfileNote", { n: WEEKS }) }}</p>
      </template>
    </section>

    <p class="fuel-note">{{ fuelStand ? t("fuelStand", { time: moment(new Date(fuelStand), now) }) : "" }} {{ t("fuelSource") }}</p>
  </Modal>
</template>

<style scoped>
.fuel-body { display: grid; gap: 20px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 900px) { .fuel-body { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 28px; } }
.fuel-note { color: var(--muted); font-size: 0.95rem; }
.fuel-stations { display: grid; gap: 12px; align-content: start; }
.fuel-station { padding: 14px 16px; border: 1px solid var(--line); border-radius: 14px; }
.fuel-shut { opacity: 0.75; }
.fuel-name { font-size: 1.15rem; font-weight: 600; overflow-wrap: anywhere; }
.fuel-price { font-size: 2.3rem; font-weight: 600; line-height: 1.15; }
.fuel-range { margin-top: 14px; font-size: 0.95rem; color: var(--muted); }
.fuel-track { position: relative; height: 8px; margin: 0 9px 10px; border-radius: 4px; background: linear-gradient(90deg, var(--ok), var(--yellow), var(--red)); }
.fuel-mark { position: absolute; top: 50%; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%; background: var(--text); border: 3px solid var(--card); }
.fuel-hours { margin-top: 10px; font-size: 0.95rem; color: var(--muted); font-variant-numeric: tabular-nums; }
.fuel-state { font-weight: 600; margin-right: 6px; }
.fuel-open { color: var(--ok); } .fuel-closed { color: var(--alert); }
.fuel-today { min-width: 0; }
.fuel-heading { font-size: 1.1rem; font-weight: 600; }
.fuel-sentence { font-size: 1.05rem; margin: 4px 0 8px; }
.fuel-facts { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px 16px; margin: 6px 0 0; font-size: 1.05rem; }
.fuel-facts dt { color: var(--muted); }
.fuel-facts dd { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; }
.fuel-facts small { display: block; font-size: 0.95rem; font-weight: 400; color: var(--muted); }
.fuel-chip { min-height: 40px; padding: 0 16px; border: 0; border-radius: 999px; font-size: 0.95rem; font-weight: 600; cursor: pointer; background: color-mix(in srgb, var(--muted) 14%, transparent); color: var(--text); }
.fuel-chip-on { background: var(--brand); color: #fff; }
</style>
