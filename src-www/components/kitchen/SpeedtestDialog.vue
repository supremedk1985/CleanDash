<script setup lang="ts">
/**
 * Window behind the internet tile: the last measurement in words, the course of download and upload with the usual
 * speed, the ping in a chart of its own, the means per time of day and every measurement as a list. How far back it
 * goes is up to the file (speedtestUrl, README).
 */
import { computed } from "vue";
import Modal from "../ui/Modal.vue";
import ChartCanvas from "../ui/ChartCanvas.vue";
import { clock, lang, shortDate, t } from "../../lib/i18n";
import { moment } from "../../lib/when";
import { chartBase, chartStyle } from "../../lib/chartStyle";
import { bewertung, byTimeOfDay, speedtest, summary, urteil, usable, type Urteil } from "../../features/speedtest";

const visible = defineModel<boolean>("visible", { default: false });

const s = speedtest;
const list = computed(() => usable(s.value.verlauf));
const sum = computed(() => summary(list.value));
const times = computed(() => byTimeOfDay(list.value));
const usual = computed(() => s.value.mittelRunter || sum.value?.down || 0);
const grade = computed(() => bewertung(s.value));
const TONE: Record<Urteil, string> = { gut: "var(--ok)", schwach: "#d97706", schlecht: "var(--red)" };
const WORD: Record<Urteil, Parameters<typeof t>[0]> = { gut: "netGood", schwach: "netWeak", schlecht: "netBad" };
const n = (x: number) => Math.round(x).toLocaleString(lang.value === "de" ? "de-DE" : "en-GB");
const when = (ms: number) => moment(new Date(ms), new Date());
/** newest first; the list stays short enough to be read, the chart shows all */
const ROWS = 12;
const rows = computed(() => [...list.value].reverse().slice(0, ROWS));

/** a tick per day where a day begins, thinned out when the file covers weeks */
const dayTicks = computed(() => {
  const l = list.value;
  if (l.length < 2) return [];
  const days: number[] = [];
  const d = new Date(l[0].at); d.setHours(0, 0, 0, 0);
  for (; d.getTime() <= l[l.length - 1].at; d.setDate(d.getDate() + 1)) if (d.getTime() >= l[0].at) days.push(d.getTime());
  const every = Math.ceil(days.length / 8);
  return days.filter((_, i) => i % every === 0);
});
function axes(unit: string) {
  const c = chartStyle.value, l = list.value;
  return {
    x: { type: "linear" as const, min: l[0]?.at, max: l[l.length - 1]?.at, offset: false, grid: { color: c.grid }, border: { display: false },
      afterBuildTicks: (axis: any) => { axis.ticks = dayTicks.value.map((value) => ({ value })); },
      ticks: { color: c.text, font: { size: 13 }, autoSkip: false, maxRotation: 0, callback: (w: string | number) => shortDate(new Date(Number(w))) } },
    y: { beginAtZero: true, grid: { color: c.grid }, border: { display: false }, ticks: { color: c.text, font: { size: 13 }, maxTicksLimit: 5, callback: (w: string | number) => `${n(Number(w))}${unit}` } },
  };
}
const line = (label: string, data: { x: number; y: number }[], colour: string) => ({
  label, data, borderColor: colour, backgroundColor: colour, borderWidth: 2, tension: 0, clip: 8,
  pointRadius: data.length > 40 ? 0 : 4, pointHoverRadius: 6, pointBorderColor: chartStyle.value.surface, pointBorderWidth: 1.5,
});
const title = (i: any[]) => (i[0] ? `${shortDate(new Date(i[0].parsed.x))} ${clock(new Date(i[0].parsed.x))}` : "");

const speedChart = computed(() => {
  const c = chartStyle.value, base = chartBase(), l = list.value;
  return {
    type: "line" as const,
    data: { datasets: [
      line(t("netDown"), l.map((m) => ({ x: m.at, y: m.runter })), c.series[0]),
      line(t("netUp"), l.map((m) => ({ x: m.at, y: m.hoch })), c.series[1]),
      ...(usual.value && l.length > 1 ? [{ label: t("netUsual"), data: [{ x: l[0].at, y: usual.value }, { x: l[l.length - 1].at, y: usual.value }], borderColor: c.quiet, backgroundColor: c.quiet, borderWidth: 2, borderDash: [6, 5], pointRadius: 0, pointHoverRadius: 0 }] : []),
    ] },
    options: {
      ...base, parsing: false as const,
      plugins: { legend: { ...base.plugins.legend, display: true }, tooltip: { ...base.plugins.tooltip, callbacks: { title, label: (x: any) => ` ${x.dataset.label}: ${n(x.parsed.y)} Mbit/s` } } },
      scales: axes(""),
    },
  };
});
const pingChart = computed(() => {
  const c = chartStyle.value, base = chartBase();
  return {
    type: "line" as const,
    data: { datasets: [line("Ping", list.value.map((m) => ({ x: m.at, y: m.ping })), c.series[3])] },
    options: { ...base, parsing: false as const, plugins: { ...base.plugins, tooltip: { ...base.plugins.tooltip, callbacks: { title, label: (x: any) => ` ${n(x.parsed.y)} ms` } } }, scales: axes(" ms") },
  };
});
</script>

<template>
  <Modal v-model:visible="visible" :title="t('netTitle')" width="66rem" data-test="speedtest-dialog">
    <div v-if="s.erreichbar && s.ok" class="net-now">
      <div class="net-value" :style="{ color: TONE[grade] }">{{ n(s.runter) }}<small>{{ t("netMbitDown") }}</small></div>
      <div class="net-value net-second">{{ n(s.hoch) }}<small>{{ t("netMbitUp") }}</small></div>
      <div class="net-value net-second">{{ n(s.ping) }}<small>{{ t("netPing") }}</small></div>
      <div class="net-word"><strong :style="{ color: TONE[grade] }">{{ t(WORD[grade]) }}</strong><br /><span class="net-note">{{ s.stand ? t("netMeasured", { time: when(s.stand.getTime()) }) : "" }}<template v-if="s.server"> · {{ s.server.split(",")[0] }}</template></span></div>
    </div>
    <p v-else class="net-note" style="color: var(--alert)">{{ t("netNone") }}</p>

    <template v-if="list.length > 1 && sum">
      <section>
        <h3 class="net-heading">{{ t("netCourse") }} <small>Mbit/s</small></h3>
        <div class="relative h-60" data-test="net-chart"><ChartCanvas :config="(speedChart as any)" /></div>
      </section>
      <div class="net-pair">
        <section>
          <h3 class="net-heading">{{ t("netPingTitle") }} <small>{{ t("netPingUsual", { n: n(sum.ping) }) }}</small></h3>
          <div class="relative h-32"><ChartCanvas :config="(pingChart as any)" /></div>
        </section>
        <section>
          <h3 class="net-heading">{{ times.length ? t("netTimes") : t("netRange") }}</h3>
          <div class="net-boxes" data-test="net-boxes">
            <div v-for="x in times" :key="x.time" class="net-box"><span>{{ t("netAt", { time: x.time }) }}</span><b>{{ n(x.down) }}</b></div>
            <template v-if="!times.length">
              <div class="net-box"><span>{{ t("netFastest") }}</span><b>{{ n(sum.fastest.runter) }}</b><span>{{ when(sum.fastest.at) }}</span></div>
              <div class="net-box"><span>{{ t("netSlowest") }}</span><b>{{ n(sum.slowest.runter) }}</b><span>{{ when(sum.slowest.at) }}</span></div>
            </template>
          </div>
          <p v-if="times.length" class="net-note mt-2">{{ t("netSpan", { slow: n(sum.slowest.runter), slowTime: when(sum.slowest.at), fast: n(sum.fastest.runter), fastTime: when(sum.fastest.at) }) }}</p>
        </section>
      </div>

      <section>
        <h3 class="net-heading">{{ t("netList") }}</h3>
        <div class="net-rows" :style="{ '--half': Math.ceil(rows.length / 2) }" data-test="net-rows">
          <div v-for="m in rows" :key="m.at" class="net-row">
            <span class="net-when">{{ when(m.at) }}</span>
            <span class="net-bar"><span :style="{ width: `${Math.min(100, (m.runter / sum.fastest.runter) * 100)}%`, background: TONE[urteil(m.runter, usual)] }"></span></span>
            <b>{{ n(m.runter) }}</b><span class="net-small">{{ n(m.hoch) }} ↑</span><span class="net-small">{{ n(m.ping) }} ms</span>
          </div>
        </div>
      </section>
    </template>
    <p class="net-note">{{ t("netNote") }}</p>
  </Modal>
</template>

<style scoped>
.net-now { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px 32px; }
.net-value { font-size: 3rem; font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums; }
.net-value small { display: block; margin-top: 6px; font-size: 0.95rem; font-weight: 400; color: var(--muted); }
.net-second { font-size: 1.9rem; font-weight: 600; }
.net-word { flex: 1; min-width: 14rem; font-size: 1.15rem; line-height: 1.35; text-align: right; }
.net-note { color: var(--muted); font-size: 0.95rem; }
.net-heading { font-size: 1.1rem; font-weight: 600; margin-bottom: 8px; }
.net-heading small { font-weight: 400; font-size: 0.95rem; color: var(--muted); }
.net-pair { display: grid; gap: 20px; grid-template-columns: minmax(0, 1fr); }
.net-boxes { display: flex; gap: 10px; }
.net-box { flex: 1; min-width: 0; padding: 10px 12px; border-radius: 12px; background: color-mix(in srgb, var(--muted) 10%, transparent); }
.net-box span { display: block; font-size: 0.95rem; color: var(--muted); }
.net-box b { font-size: 1.5rem; font-variant-numeric: tabular-nums; }
.net-rows { display: grid; column-gap: 32px; }
.net-row { display: grid; grid-template-columns: 5.2rem minmax(0, 1fr) 2.6rem 3.4rem 3.9rem; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid var(--line); font-size: 1rem; font-variant-numeric: tabular-nums; }
.net-row b { text-align: right; }
.net-small { text-align: right; color: var(--muted); font-size: 0.95rem; }
.net-bar { height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--muted) 16%, transparent); overflow: hidden; }
.net-bar > span { display: block; height: 100%; border-radius: 4px; }
@media (min-width: 900px) {
  .net-pair { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 32px; }
  /* two columns, read from top to bottom */
  .net-rows { grid-template-rows: repeat(var(--half), auto); grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); }
}
@media (max-width: 639px) { .net-word { text-align: left; } .net-row { grid-template-columns: 4.8rem minmax(0, 1fr) 2.3rem 2.7rem 3.5rem; gap: 6px; } }
</style>
