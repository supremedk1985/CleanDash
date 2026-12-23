<script setup lang="ts">
/**
 * 3D printer tile: camera, job, progress and times while it prints; afterwards since when it is done and whether it has
 * cooled down. A tap opens the window with the large picture and the temperatures.
 */
import { computed, ref } from "vue";
import { clock, t } from "../../lib/i18n";
import { moment } from "../../lib/when";
import { isCool, printer, type PrintState } from "../../features/printer3d";
import PrinterCam from "./PrinterCam.vue";
import PrinterDialog from "./PrinterDialog.vue";

const open = ref(false);
const p = printer;

function hhmm(sec: number) {
  return `${String(Math.floor(sec / 3600)).padStart(2, "0")}:${String(Math.floor((sec % 3600) / 60)).padStart(2, "0")}`;
}
/** what is worth saying besides a running print */
const WORD: Partial<Record<PrintState, Parameters<typeof t>[0]>> = { paused: "printerPaused", stopping: "printerStopping", error: "printerError", idle: "printerIdle", offline: "printerOffline" };
const line = computed(() => {
  const x = p.value;
  if (x.state !== "done") return WORD[x.state] ? t(WORD[x.state]!) : "";
  const cool = isCool(x);
  return [t("printerDoneAt", { time: x.doneAt ? moment(new Date(x.doneAt), new Date()) : "–" }), cool === null ? "" : t(cool ? "printerCool" : "printerHot")].filter(Boolean).join(" · ");
});
</script>
<template>
  <div>
  <card data-test="printer" class="cursor-pointer" role="button" tabindex="0" :aria-label="t('printerShow')"
    @click="open = true" @keydown.enter="open = true" @keydown.space.prevent="open = true">
    <template #title>
      <div class="flex items-center gap-2">
        <span class="flex-1">{{ t("printerTitle") }}</span>
        <i class="mdi mdi-chevron-right text-2xl leading-none" style="color: var(--brand)" aria-hidden="true"></i>
      </div>
    </template>
    <template #content>
      <div v-if="p.state !== 'off'" class="flex justify-center items-center w-full">
        <div class="w-full max-w-xl aspect-[6/4] overflow-hidden"><PrinterCam /></div>
      </div>
      <div v-else class="m-4 text-center font-light">{{ t("printerOff") }}</div>
    </template>
    <template v-if="p.state !== 'off'" #footer>
      <div v-if="p.job" class="font-bold" style="overflow-wrap: anywhere;">
        <i class="mdi" :class="p.state === 'done' ? 'mdi-check-circle-outline' : ['mdi-timer-sand', { 'is-printing': p.state === 'printing' }]" style="font-size: 1.2rem;" aria-hidden="true"></i>
        {{ p.job }}
      </div>
      <ProgressBar v-if="p.job" :value="p.progress ?? 0"></ProgressBar>
      <div v-if="p.state === 'printing'" class="w-full flex flex-wrap justify-between gap-x-4 mt-3" data-test="printer-times">
        <span v-if="p.elapsed">{{ t("printerElapsed", { time: hhmm(p.elapsed) }) }}</span>
        <template v-if="p.endsAt">
          <span>{{ t("printerLeft", { time: hhmm(Math.max(0, p.endsAt - Date.now()) / 1000) }) }}</span>
          <span class="font-semibold">{{ t("printerEnds", { time: clock(new Date(p.endsAt)) }) }}</span>
        </template>
      </div>
      <div v-if="line" class="mt-3" :class="{ 'font-semibold': p.state === 'error' || p.state === 'paused' }" :style="p.state === 'error' || p.state === 'paused' ? { color: 'var(--alert)' } : undefined" data-test="printer-line">{{ line }}</div>
    </template>
  </card>
  <PrinterDialog v-model:visible="open" />
  </div>
</template>
<style lang="css" scoped>
.is-printing {
  animation: printPulse 2s ease-in-out infinite;
}

@keyframes printPulse {
  0% {
    transform: scale(1);
    opacity: 1;
  }

  50% {
    transform: scale(1.08);
    opacity: .3  }

  100% {
    transform: scale(1);
    opacity: 1;
  }
}
</style>
