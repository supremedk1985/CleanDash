<script setup lang="ts">
/**
 * Dishwasher tile: time left and end time while a program runs, otherwise what is going on — above all whether there are
 * clean dishes inside that nobody has unloaded yet (features/dishwasher.ts). Low salt or rinse aid is said here too.
 * A tap opens the window with the last run, the door, the supplies and the programs compared.
 */
import { computed, ref } from "vue";
import { clock, t } from "../../lib/i18n";
import { moment } from "../../lib/when";
import { dishwasher, dishwasherNow, programName, programNames, timeLeft } from "../../features/dishwasher";
import DishwasherDialog from "./DishwasherDialog.vue";

const open = ref(false);
const m = dishwasher;
const program = computed(() => (m.value?.program ? programName(m.value.program, programNames.value) : ""));
const low = computed(() => (m.value?.supplies ?? []).filter((s) => s.level !== "ok"));

/** Everything except a running program with a known end: symbol, a word and a line below. */
const view = computed<{ icon: string; tone?: string; title: string; sub?: string }>(() => {
  const x = m.value;
  const time = (ms: number) => moment(new Date(ms), new Date(dishwasherNow.value));
  const last = x?.last
    ? t(x.last.aborted ? "dwLastAborted" : "dwLastDone", { program: programName(x.last.program, programNames.value), time: time(x.last.to) }) : undefined;
  if (x?.clean) return { icon: "mdi-silverware-clean", tone: "var(--ok)", title: t("dwClean"), sub: t("dwCleanSince", { time: time(x.last!.to) }) };
  switch (x?.state) {
    case "running": return { icon: "mdi-dishwasher", title: t("dwRunning"), sub: t("dwNoEnd") };
    case "delayed": return { icon: "mdi-sun-clock-outline", title: t("dwDelayed"), sub: x.startsAt ? t("dwStartsAt", { time: clock(new Date(x.startsAt)) }) : t("dwWaits") };
    case "finished": return { icon: "mdi-check-circle-outline", tone: "var(--ok)", title: t("dwFinished"), sub: last };
    case "ready": return { icon: "mdi-check-circle-outline", title: t("dwReady"), sub: last };
    case "paused": return { icon: "mdi-hand-back-right-outline", tone: "var(--alert)", title: t("dwPaused") };
    case "error": return { icon: "mdi-alert-outline", tone: "var(--alert)", title: t("dwError") };
    case "off": return { icon: "mdi-power-plug-off-outline", title: t("dwOff"), sub: last };
    default: return { icon: "mdi-power-plug-off-outline", title: t("dwUnknown") };
  }
});
</script>

<template>
  <div>
  <card data-test="dishwasher" class="cursor-pointer" role="button" tabindex="0" :aria-label="t('dwShow')"
    @click="open = true" @keydown.enter="open = true" @keydown.space.prevent="open = true">
    <template #title>
      <div class="flex items-center gap-2">
        <span class="flex-1">{{ t("dwTitle") }} <small v-if="m?.connected && program && (m.state === 'running' || m.state === 'delayed')" class="font-light" data-test="dw-program">{{ program }}</small></span>
        <i class="mdi mdi-chevron-right text-2xl leading-none" style="color: var(--brand)" aria-hidden="true"></i>
      </div>
    </template>
    <template #content>
      <!-- honesty first: without the cloud every state below is old -->
      <div v-if="m && !m.connected" class="flex items-center gap-3 px-4 py-3 rounded-xl bg-orange-50 dark:bg-orange-950 text-orange-700 dark:text-orange-300" data-test="dw-offline">
        <i class="mdi mdi-cloud-off-outline" style="font-size: 40px" aria-hidden="true"></i>
        <div>
          <div class="text-xl font-bold">{{ t("dwOfflineTitle") }}</div>
          <div class="text-sm">{{ t("dwOfflineText", { state: t(m.state === "running" ? "dwRunning" : m.state === "ready" ? "dwReady" : "dwUnknown") }) }}</div>
        </div>
      </div>
      <template v-else>
        <div v-if="m?.endsAt" class="w-full flex my-3" data-test="dw-running">
          <div class="flex-shrink text-center">
            <div class="text-6xl"><span class="mdi mdi-timer-sand" aria-hidden="true"></span></div>
            <div class="mt-2 text-5xl" data-test="dw-left">{{ timeLeft(m.endsAt, dishwasherNow) }}</div>
          </div>
          <div class="flex-1"></div>
          <div class="flex-shrink text-center">
            <div class="text-6xl"><span class="mdi mdi-clock-time-three-outline" aria-hidden="true"></span></div>
            <div class="mt-2 text-5xl" data-test="dw-end">{{ clock(new Date(m.endsAt)) }}</div>
          </div>
        </div>
        <div v-else class="flex items-center" data-test="dw-state">
          <i :class="['mdi', view.icon]" class="leading-none" :style="{ fontSize: '44px', color: view.tone }" aria-hidden="true"></i>
          <div class="ml-4 min-w-0">
            <div class="text-xl font-bold" :style="{ color: view.tone }">{{ view.title }}</div>
            <div v-if="view.sub" class="text-sm text-gray-500 dark:text-gray-400">{{ view.sub }}</div>
          </div>
        </div>
        <ProgressBar v-if="m?.endsAt" class="mt-4" :value="m.progress ?? 0"></ProgressBar>
      </template>
      <div v-for="s in low" :key="s.kind" class="flex items-center gap-2 mt-3 text-sm font-semibold" style="color: var(--alert)" data-test="dw-supply">
        <i :class="['mdi', s.kind === 'salt' ? 'mdi-shaker-outline' : 'mdi-bottle-tonic-outline', 'text-xl', 'leading-none']" aria-hidden="true"></i>
        {{ t(s.kind === "salt" ? "dwSalt" : "dwRinse") }}: {{ t(s.level === "low" ? "dwSupplyLow" : "dwSupplyEmpty") }}
      </div>
    </template>
  </card>
  <DishwasherDialog v-model:visible="open" />
  </div>
</template>
