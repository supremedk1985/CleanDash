<script setup lang="ts">
/**
 * Window behind the dishwasher tile. Left: what it does now, the last run, the door, salt and rinse aid. Right: the
 * programs compared — how long each takes and when it would be done if it were started now, with the machine's own
 * estimate for power and water. Below, when the history adapter records them, the runs of the last 30 days.
 */
import { computed, ref, watch } from "vue";
import Modal from "../ui/Modal.vue";
import { clock, t } from "../../lib/i18n";
import { dayLabel, duration, moment } from "../../lib/when";
import { dishwasher, dishwasherNow, loadPrograms, loadRuns, programName, programNames, programs, timeLeft, type Run } from "../../features/dishwasher";

const visible = defineModel<boolean>("visible", { default: false });
const m = dishwasher;
const runs = ref<Run[]>([]);

watch(visible, (open) => {
  if (!open) return;
  loadPrograms().catch(() => undefined)               // keeps the list it has
    .then(() => loadRuns()).then((r) => (runs.value = r), () => (runs.value = []));
}, { immediate: true });

const name = (key: string) => programName(key, programNames.value);
const now = computed(() => new Date(dishwasherNow.value));
const at = (ms: number) => moment(new Date(ms), now.value);
const busy = computed(() => m.value?.state === "running" || m.value?.state === "paused");
/** "Di 20:32 – 01:09" and "4 Std. 37 min", without a start that is not known for sure */
function runText(r: Run): string[] {
  return r.from === null ? [at(r.to)] : [`${at(r.from)} – ${clock(new Date(r.to))}`, duration(r.to - r.from)];
}

const headline = computed(() => {
  const x = m.value;
  if (!x) return { icon: "mdi-dishwasher", tone: undefined, title: t("dwUnknown"), sub: "" };
  if (x.clean) return { icon: "mdi-silverware-clean", tone: "var(--ok)", title: t("dwClean"), sub: t("dwCleanSince", { time: at(x.last!.to) }) };
  const word = { running: "dwRunning", delayed: "dwDelayed", ready: "dwReady", finished: "dwFinished", paused: "dwPaused", error: "dwError", off: "dwOff", unknown: "dwUnknown" } as const;
  const sub = x.state === "running" ? [name(x.program), x.startedAt ? t("dwStarted", { time: at(x.startedAt) }) : ""].filter(Boolean).join(" · ")
    : x.state === "delayed" ? [name(x.program), x.startsAt ? t("dwStartsAt", { time: at(x.startsAt) }) : t("dwWaits")].filter(Boolean).join(" · ") : "";
  return { icon: "mdi-dishwasher", tone: x.state === "error" || x.state === "paused" ? "var(--alert)" : undefined, title: t(word[x.state]), sub };
});

const facts = computed(() => {
  const x = m.value;
  if (!x) return [];
  const out: { icon: string; label: string; value: string; small?: string[]; tone?: string }[] = [];
  if (x.last) out.push({ icon: "mdi-history", label: t("dwLastRun"), value: x.last.aborted ? t("dwAborted", { program: name(x.last.program) }) : name(x.last.program), small: runText(x.last) });
  if (x.door) out.push({ icon: x.door === "open" ? "mdi-door-open" : "mdi-door-closed", label: t("dwDoor"), value: t(x.door === "open" ? "dwDoorOpen" : "dwDoorClosed"), small: x.doorAt ? [t("dwSince", { time: at(x.doorAt) })] : undefined });
  for (const s of x.supplies) {
    out.push({
      icon: s.kind === "salt" ? "mdi-shaker-outline" : "mdi-bottle-tonic-outline", label: t(s.kind === "salt" ? "dwSalt" : "dwRinse"),
      value: t(s.level === "ok" ? "dwSupplyOk" : s.level === "low" ? "dwSupplyLow" : "dwSupplyEmpty"), tone: s.level === "ok" ? undefined : "var(--alert)",
    });
  }
  return out;
});
const SHOWN = 8;
</script>

<template>
  <Modal v-model:visible="visible" :title="t('dwTitle')" width="64rem" data-test="dishwasher-dialog">
    <p v-if="m && !m.connected" class="dw-offline"><i class="mdi mdi-cloud-off-outline" aria-hidden="true"></i> {{ t("dwOffline") }}</p>

    <div class="dw-body">
      <div class="dw-left">
        <div class="dw-now" data-test="dw-now">
          <i :class="['mdi', headline.icon]" class="dw-now-icon" :style="{ color: headline.tone }" aria-hidden="true"></i>
          <div class="min-w-0">
            <div class="dw-now-title" :style="{ color: headline.tone }">{{ headline.title }}</div>
            <div v-if="headline.sub" class="dw-muted">{{ headline.sub }}</div>
          </div>
        </div>
        <div v-if="m?.endsAt" class="dw-run" data-test="dw-dialog-running">
          <div class="flex justify-between items-baseline gap-3">
            <span class="dw-big">{{ t("dwLeft", { time: timeLeft(m.endsAt, dishwasherNow) }) }}</span>
            <span class="dw-big">{{ t("dwEnds", { time: clock(new Date(m.endsAt)) }) }}</span>
          </div>
          <ProgressBar class="mt-2" :value="m.progress ?? 0"></ProgressBar>
        </div>
        <div v-for="f in facts" :key="f.label" class="dw-fact" data-test="dw-fact">
          <i :class="['mdi', f.icon]" class="dw-fact-icon" :style="{ color: f.tone }" aria-hidden="true"></i>
          <span class="dw-fact-label">{{ f.label }}</span>
          <span class="dw-fact-value" :style="{ color: f.tone }">{{ f.value }}<small v-if="f.small"><template v-for="(x, i) in f.small" :key="i">{{ i ? " · " : "" }}<span class="whitespace-nowrap">{{ x }}</span></template></small></span>
        </div>
      </div>

      <div v-if="programs.length" class="dw-right" data-test="dw-programs">
        <h3 class="dw-heading">{{ busy ? t("dwCompare") : t("dwIfNow") }}</h3>
        <div v-for="p in programs" :key="p.key" class="dw-program" :class="{ 'dw-program-on': busy && m?.program === p.key }" data-test="dw-program-row">
          <span class="dw-program-name">{{ p.name }}</span>
          <span v-if="!busy" class="dw-program-end">{{ t("dwEnds", { time: clock(new Date(dishwasherNow + p.seconds * 1000)) }) }}</span>
          <span class="dw-program-time">{{ duration(p.seconds * 1000) }}</span>
          <span class="dw-bars">
            <span v-if="p.energy !== null" class="dw-bar" :title="t('dwEnergy')"><i class="mdi mdi-flash" style="color: #d97706" aria-hidden="true"></i>
              <span class="dw-track"><span :style="{ width: `${Math.min(100, p.energy)}%`, background: '#f59e0b' }"></span></span><span class="dw-percent">{{ p.energy }} %</span></span>
            <span v-if="p.water !== null" class="dw-bar" :title="t('dwWater')"><i class="mdi mdi-water" style="color: #0284c7" aria-hidden="true"></i>
              <span class="dw-track"><span :style="{ width: `${Math.min(100, p.water)}%`, background: '#0ea5e9' }"></span></span><span class="dw-percent">{{ p.water }} %</span></span>
          </span>
        </div>
        <p class="dw-note">{{ t("dwProgramsNote") }}</p>
      </div>
    </div>

    <div v-if="runs.length" data-test="dw-runs">
      <h3 class="dw-heading">{{ t("dwRuns") }} <small class="dw-muted font-normal">{{ t("dwRunCount", { n: runs.length }) }}</small></h3>
      <div class="dw-runs" :style="{ '--half': Math.ceil(Math.min(runs.length, SHOWN) / 2) }">
        <div v-for="r in runs.slice(0, SHOWN)" :key="r.to" class="dw-runrow">
          <span class="dw-runday">{{ dayLabel(new Date(r.from ?? r.to), now) }}</span>
          <span class="tabular-nums">{{ r.from ? clock(new Date(r.from)) + " – " : "" }}{{ clock(new Date(r.to)) }}</span>
          <span class="dw-runname">{{ r.aborted ? t("dwAborted", { program: name(r.program) }) : name(r.program) }}</span>
          <span v-if="r.from" class="dw-muted">{{ duration(r.to - r.from) }}</span>
        </div>
      </div>
    </div>
  </Modal>
</template>

<style scoped>
.dw-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; }
@media (min-width: 900px) { .dw-body:has(.dw-right) { grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: 32px; } }
.dw-left { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.dw-muted { color: var(--muted); }
.dw-offline { color: var(--alert); font-size: 1rem; }
.dw-now { display: flex; align-items: center; gap: 16px; padding-bottom: 12px; }
.dw-now-icon { font-size: 3.6rem; line-height: 1; }
.dw-now-title { font-size: 1.6rem; font-weight: 700; line-height: 1.2; }
.dw-run { padding: 4px 0 14px; }
.dw-big { font-size: 1.25rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.dw-fact { display: grid; grid-template-columns: 1.8rem 6.5rem minmax(0, 1fr); align-items: start; gap: 10px; padding: 11px 0; border-top: 1px solid var(--line); font-size: 1.05rem; }
.dw-fact-icon { font-size: 1.5rem; line-height: 1.6rem; color: var(--muted); }
.dw-fact-label { color: var(--muted); line-height: 1.6rem; }
.dw-fact-value { font-weight: 600; line-height: 1.6rem; }
.dw-fact-value small { display: block; font-weight: 400; font-size: 0.95rem; line-height: 1.35; color: var(--muted); font-variant-numeric: tabular-nums; }
.dw-heading { font-size: 1.1rem; font-weight: 600; margin-bottom: 6px; }
.dw-program { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; gap: 2px 12px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--line); margin-bottom: 8px; }
.dw-program-on { border-color: var(--brand); background: color-mix(in srgb, var(--brand) 10%, transparent); }
.dw-program-name { font-size: 1.1rem; font-weight: 600; }
.dw-program-end { font-size: 1.1rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.dw-program-time { grid-column: 1; color: var(--muted); font-variant-numeric: tabular-nums; }
.dw-program-on .dw-program-time, .dw-program:not(:has(.dw-program-end)) .dw-program-time { grid-column: auto; }
.dw-bars { display: flex; gap: 16px; grid-column: 1 / -1; margin-top: 4px; }
.dw-bar { flex: 1; display: flex; align-items: center; gap: 6px; font-size: 0.9rem; color: var(--muted); }
.dw-track { flex: 1; height: 7px; border-radius: 4px; background: color-mix(in srgb, var(--muted) 20%, transparent); overflow: hidden; }
.dw-track > span { display: block; height: 100%; border-radius: 4px; }
.dw-percent { font-variant-numeric: tabular-nums; white-space: nowrap; }
.dw-note { color: var(--muted); font-size: 0.9rem; }
.dw-runs { display: grid; column-gap: 32px; }
/* two columns, read from top to bottom */
@media (min-width: 900px) { .dw-runs { grid-template-rows: repeat(var(--half), auto); grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); } }
.dw-runrow { display: flex; flex-wrap: wrap; gap: 2px 14px; padding: 9px 0; border-top: 1px solid var(--line); font-size: 1rem; }
.dw-runday { width: 5.5rem; font-weight: 600; }
.dw-runname { flex: 1; min-width: 6rem; }
</style>
