<script setup lang="ts">
/**
 * Window behind the 3D printer tile: the camera large, next to it what the printer does, the job with its times and the
 * temperatures of nozzle and bed against their targets. After a print it says whether everything is cool enough to touch.
 * The values are read every ten seconds while the window is open (features/printer3d.ts).
 */
import { computed, onBeforeUnmount, ref, watch } from "vue";
import Modal from "../ui/Modal.vue";
import PrinterCam from "./PrinterCam.vue";
import { clock, t, upTo1 } from "../../lib/i18n";
import { duration, moment } from "../../lib/when";
import { rawConfig } from "../../lib/store";
import { isCool, isHeating, poll, printer, type Heater, type PrintState } from "../../features/printer3d";

const visible = defineModel<boolean>("visible", { default: false });
const p = printer;
const now = ref(new Date());

let timer: ReturnType<typeof setInterval> | undefined;
const refresh = () => { now.value = new Date(); poll().catch(() => undefined); };
watch(visible, (open) => {
  clearInterval(timer);
  if (open) { refresh(); timer = setInterval(refresh, 10_000); }
}, { immediate: true });
onBeforeUnmount(() => clearInterval(timer));

const camera = computed(() => !!rawConfig.value.printerWebcamUrl && p.value.state !== "off");
const WORD: Record<PrintState, Parameters<typeof t>[0]> = {
  off: "printerOffShort", offline: "printerOffline", printing: "printerPrinting", paused: "printerPaused", stopping: "printerStopping", error: "printerError", done: "printerDone", idle: "printerIdle",
};
const ICON: Record<PrintState, string> = {
  off: "mdi-power-plug-off-outline", offline: "mdi-lan-disconnect", printing: "mdi-printer-3d-nozzle", paused: "mdi-pause-circle-outline", stopping: "mdi-stop-circle-outline",
  error: "mdi-alert-outline", done: "mdi-check-circle-outline", idle: "mdi-printer-3d",
};
const tone = computed(() => (p.value.state === "error" || p.value.state === "paused" ? "var(--alert)" : p.value.state === "done" ? "var(--ok)" : undefined));
const cool = computed(() => isCool(p.value));

const rows = computed(() => {
  const x = p.value, out: { label: string; value: string }[] = [];
  if (x.endsAt) {
    out.push({ label: t("printerRowLeft"), value: duration(x.endsAt - now.value.getTime()) }, { label: t("printerRowEnds"), value: clock(new Date(x.endsAt)) });
  }
  if (x.doneAt) out.push({ label: t("printerRowDone"), value: moment(new Date(x.doneAt), now.value) });
  if (x.elapsed) out.push({ label: t(x.doneAt ? "printerRowTook" : "printerRowElapsed"), value: duration(x.elapsed * 1000) });
  return out;
});

const SCALE: Record<Heater["kind"], number> = { nozzle: 300, bed: 120 };
const share = (v: number, h: Heater) => `${Math.max(0, Math.min(100, (v / SCALE[h.kind]) * 100))}%`;
const heaterName = (h: Heater) => (h.kind === "bed" ? t("printerBed") : h.tool ? t("printerNozzleN", { n: h.tool }) : t("printerNozzle"));
const colour = (h: Heater) => (h.actual <= 40 ? "#0ea5e9" : h.actual <= 80 ? "#f59e0b" : "#dc2626");
</script>

<template>
  <Modal v-model:visible="visible" :title="t('printerTitle')" :width="camera ? '74rem' : '34rem'" data-test="printer-dialog">
    <div class="pr-body" :class="{ 'pr-with-cam': camera }">
      <div v-if="camera" class="pr-cam"><PrinterCam /></div>
      <div class="pr-side">
        <div class="pr-now">
          <i :class="['mdi', ICON[p.state]]" class="pr-icon" :style="{ color: tone }" aria-hidden="true"></i>
          <div class="pr-state" :style="{ color: tone }" data-test="printer-state">{{ t(WORD[p.state]) }}</div>
        </div>

        <template v-if="p.job">
          <div class="pr-label">{{ t(p.state === "printing" || p.state === "paused" ? "printerJob" : "printerLast") }}</div>
          <div class="pr-job" data-test="printer-job">{{ p.job }}</div>
          <ProgressBar v-if="p.progress !== null && !p.doneAt" class="mt-2" :value="p.progress"></ProgressBar>
          <dl class="pr-rows"><template v-for="r in rows" :key="r.label"><dt>{{ r.label }}</dt><dd>{{ r.value }}</dd></template></dl>
        </template>

        <div v-if="p.heaters.length" class="pr-heaters" data-test="printer-heaters">
          <div v-for="h in p.heaters" :key="`${h.kind}${h.tool}`" class="pr-heater">
            <span class="pr-label">{{ heaterName(h) }}</span>
            <span class="pr-temp">{{ upTo1(h.actual) }} °C<small v-if="h.target > 0"> {{ t(isHeating(h) ? "printerHeatsTo" : "printerTarget", { temp: Math.round(h.target) }) }}</small></span>
            <span class="pr-track"><span :style="{ width: share(h.actual, h), background: colour(h) }"></span><i v-if="h.target > 0" :style="{ left: share(h.target, h) }" aria-hidden="true"></i></span>
          </div>
        </div>
        <p v-if="p.state === 'done' && cool !== null" class="pr-hint" :class="cool ? 'pr-cool' : 'pr-hot'" data-test="printer-hint">
          <i :class="['mdi', cool ? 'mdi-hand-back-right-outline' : 'mdi-fire-alert']" aria-hidden="true"></i> {{ t(cool ? "printerSafe" : "printerStillHot") }}
        </p>
      </div>
    </div>
  </Modal>
</template>

<style scoped>
.pr-body { display: grid; gap: 20px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 900px) { .pr-with-cam { grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr); gap: 28px; } }
.pr-cam { border-radius: 12px; overflow: hidden; background: #0b0f13; align-self: start; }
.pr-side { min-width: 0; }
.pr-now { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; }
.pr-icon { font-size: 3rem; line-height: 1; }
.pr-state { font-size: 1.5rem; font-weight: 700; line-height: 1.2; }
.pr-label { color: var(--muted); font-size: 1rem; }
.pr-job { font-size: 1.15rem; font-weight: 600; overflow-wrap: anywhere; }
.pr-rows { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px 18px; margin: 12px 0 0; font-size: 1.05rem; }
.pr-rows dt { color: var(--muted); }
.pr-rows dd { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; }
.pr-heaters { display: grid; gap: 14px; margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--line); }
.pr-heater { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; gap: 4px 12px; }
.pr-temp { font-size: 1.3rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.pr-temp small { margin-left: 6px; font-size: 0.95rem; font-weight: 400; color: var(--muted); }
.pr-track { grid-column: 1 / -1; position: relative; display: block; height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--muted) 20%, transparent); }
.pr-track > span { display: block; height: 100%; border-radius: 4px; transition: width 0.4s; }
.pr-track > i { position: absolute; top: -4px; width: 3px; height: 16px; margin-left: -1px; border-radius: 2px; background: var(--text); }
.pr-hint { display: flex; align-items: center; gap: 10px; margin-top: 18px; padding: 12px 14px; border-radius: 12px; font-size: 1.05rem; font-weight: 500; }
.pr-hint .mdi { font-size: 1.6rem; line-height: 1; }
.pr-cool { background: color-mix(in srgb, var(--ok) 14%, transparent); }
.pr-hot { background: var(--alert-tint); color: var(--alert); }
</style>
