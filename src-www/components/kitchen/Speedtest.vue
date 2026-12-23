<script setup lang="ts">
/**
 * Die Kachel zur Internetgeschwindigkeit.
 *
 * Drei Dinge soll man ohne Nachdenken sehen:
 *   1. Wie schnell es zuletzt war          -> die große Zahl
 *   2. Ob das normal ist                   -> Farbe, gemessen am eigenen Mittel
 *   3. Wann gemessen wurde                 -> Zeile darunter
 *
 * Der Balkenverlauf darunter zeigt die letzten Messungen. Er hat bewusst keine
 * Achse und keine Zahlen: Aus zwei Metern Entfernung liest niemand Zahlen, aber
 * jeder sieht, ob ein Balken deutlich kürzer ist als die anderen.
 *
 * Zahlen, Achsen und Uhrzeiten stehen im Fenster dahinter (Antippen, SpeedtestDialog).
 */
import { computed, ref } from "vue";
import { speedtest, bewertung, TILE_BARS } from "../../features/speedtest";
import { clock, t } from "../../lib/i18n";
import SpeedtestDialog from "./SpeedtestDialog.vue";

const open = ref(false);

const zustand = computed(() => bewertung(speedtest.value));

const stand = computed(() =>
  speedtest.value.stand
    ? clock(speedtest.value.stand)
    : null,
);

/** Die letzten Messungen; eine Datei mit Wochen an Verlauf soll die Balken nicht zu Strichen machen. */
const balken = computed(() => speedtest.value.verlauf.slice(-TILE_BARS));
/** Höchster Wert darin -- die Balken werden daran skaliert. */
const spitze = computed(() =>
  Math.max(1, ...balken.value.map((m) => m.runter)),
);

function uhrzeit(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("de-DE", { weekday: "short", hour: "2-digit", minute: "2-digit" });
}
</script>

<template>
  <div>
  <card data-test="speedtest" class="cursor-pointer" role="button" tabindex="0" :aria-label="t('netShow')"
    @click="open = true" @keydown.enter="open = true" @keydown.space.prevent="open = true">
    <template #title>
      <div class="flex items-center gap-2">
        <span class="flex-1">{{ t("tileSpeed") }}
          <small v-if="speedtest.mittelRunter">{{ t("netMean", { n: Math.round(speedtest.mittelRunter) }) }}</small></span>
        <i class="mdi mdi-chart-line text-2xl leading-none" style="color: var(--brand)" aria-hidden="true"></i>
      </div>
    </template>
    <template #content>
      <div v-if="!speedtest.erreichbar || !speedtest.ok"
           class="mb-2 px-3 py-1 rounded-lg text-sm bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400"
           data-pruef="speedtest-fehler">
        {{ t("netNone") }}<span v-if="stand"> {{ t("netAsOf", { time: stand }) }}</span>
      </div>

      <template v-else>
        <div class="flex items-baseline gap-3" data-pruef="speedtest-werte">
          <div class="text-3xl font-semibold"
               :class="{
                 'text-emerald-600 dark:text-emerald-400': zustand === 'gut',
                 'text-amber-600 dark:text-amber-400': zustand === 'schwach',
                 'text-red-600 dark:text-red-400': zustand === 'schlecht',
               }"
               data-pruef="runter">{{ Math.round(speedtest.runter) }}</div>
          <div class="text-sm text-gray-500 dark:text-gray-400">{{ t("netMbitDown") }}</div>
          <div class="flex-1"></div>
          <div class="text-sm text-gray-600 dark:text-gray-300" data-pruef="hoch">
            {{ t("netUpShort", { n: Math.round(speedtest.hoch) }) }}
          </div>
          <div class="text-sm text-gray-500 dark:text-gray-400" data-pruef="ping">
            {{ Math.round(speedtest.ping) }} ms
          </div>
        </div>

        <!-- Der Verlauf: ein Balken je Messung, ohne Achse und ohne Zahlen. -->
        <div v-if="balken.length > 1"
             class="flex items-end gap-1 h-10 mt-3" data-pruef="verlauf">
          <div v-for="(m, i) in balken" :key="i"
               class="flex-1 rounded-t bg-emerald-500/70 dark:bg-emerald-400/60"
               :style="{ height: Math.max(8, (m.runter / spitze) * 100) + '%' }"
               :title="uhrzeit(m.wann) + ': ' + Math.round(m.runter) + ' Mbit/s'"
               :data-runter="Math.round(m.runter)"></div>
        </div>

        <div class="pt-2 text-sm text-gray-500 dark:text-gray-400" data-pruef="speedtest-stand">
          <span v-if="stand">{{ t("netMeasuredAt", { time: stand }) }}</span>
          <span v-if="speedtest.server"> · {{ speedtest.server.split(",")[0] }}</span>
        </div>
      </template>
    </template>
  </card>
  <SpeedtestDialog v-model:visible="open" />
  </div>
</template>
