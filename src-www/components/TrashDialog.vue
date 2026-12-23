<script setup lang="ts">
/**
 * All collections of the coming weeks: on top one card per bin ("when is paper collected again?"), below a calendar
 * ("what is collected when?"). Tapping a bin shows only its days in the calendar, tapping it again shows all.
 * Data and rules: features/trash.ts.
 */
import { computed, ref, watch } from "vue";
import Modal from "./ui/Modal.vue";
import Bin from "./ui/Bin.vue";
import { config } from "../lib/store";
import { shortDate, t, weekdays, whenDays } from "../lib/i18n";
import { istHandy } from "../lib/phone";
import { calendar, loadOutlook, type TrashOutlook } from "../features/trash";

const visible = defineModel<boolean>("visible", { default: false });

const outlook = ref<TrashOutlook | null>(null);
const failed = ref(false);
/** name of the bin the calendar is reduced to; null = all */
const only = ref<string | null>(null);
const now = ref(new Date());

async function load() {
  const instance = config.value?.trash?.instance;
  only.value = null;
  failed.value = false;
  now.value = new Date();
  if (!instance) return;
  try { outlook.value = await loadOutlook(instance, now.value); } catch { failed.value = true; outlook.value = null; }
}
watch(visible, (open) => { if (open) void load(); }, { immediate: true });

const weeks = computed(() => calendar(outlook.value?.days ?? [], now.value));
const last = computed(() => outlook.value?.days.at(-1)?.date ?? null);
const shownBins = (bins: { name: string; color: string }[]) => bins.filter((b) => !only.value || b.name === only.value);
/** "24." and, where a month begins, "1. Jan" */
function dayNumber(d: Date): string {
  return d.getDate() === 1 ? shortDate(d, "month") : `${d.getDate()}.`;
}
</script>

<template>
  <Modal v-model:visible="visible" :title="t('trashWindow')" width="66rem" data-test="trash-dialog">
    <p v-if="failed" class="trash-note" data-test="trash-error">{{ t("trashError") }}</p>
    <p v-else-if="!outlook" class="trash-note">{{ t("loading") }}</p>
    <p v-else-if="!outlook.days.length" class="trash-note" data-test="trash-none">{{ t("trashNone") }}</p>
    <template v-else>
      <div class="trash-bins">
        <button v-for="b in outlook.bins" :key="b.name" type="button" class="trash-bin" :class="{ 'trash-on': only === b.name, 'trash-off': only && only !== b.name }"
          :aria-pressed="only === b.name" data-test="trash-bin" @click="only = only === b.name ? null : b.name">
          <Bin class="trash-art" :color="b.color" :width="istHandy ? 34 : 58" />
          <span class="trash-name">{{ b.name }}</span>
          <span class="trash-facts">
            <template v-if="b.dates.length">
              <span class="trash-when" :class="{ 'trash-soon': b.dates[0].days <= 1 }">{{ whenDays(b.dates[0].days) }}</span>
              <span class="trash-date">{{ shortDate(b.dates[0].date) }}</span>
              <span v-if="b.dates[1]" class="trash-date">{{ t("trashAfter", { date: shortDate(b.dates[1].date) }) }}</span>
            </template>
            <span v-else class="trash-date">{{ t("trashNoDate") }}</span>
          </span>
        </button>
      </div>

      <div v-if="outlook.whole" class="trash-calendar" data-test="trash-calendar">
        <div v-for="w in weekdays()" :key="w" class="trash-weekday">{{ w }}</div>
        <template v-for="(week, wi) in weeks" :key="wi">
          <div v-for="(c, di) in week" :key="di" class="trash-day" :class="{ 'trash-past': c.past, 'trash-now': c.today, 'trash-weekend': di > 4, 'trash-full': shownBins(c.bins).length }"
            :data-test="shownBins(c.bins).length ? 'trash-day' : undefined">
            <span class="trash-number">{{ dayNumber(c.date) }}<span v-if="c.today" class="trash-today">{{ t("today") }}</span></span>
            <span v-for="b in shownBins(c.bins)" :key="b.name" class="trash-entry" :title="b.name">
              <Bin :color="b.color" :width="26" /><span class="trash-entry-name">{{ b.name }}</span>
            </span>
          </div>
        </template>
      </div>
      <p class="trash-note">{{ outlook.whole && last ? t("trashUntil", { date: shortDate(last) }) : t("trashOnlyNext") }}</p>
    </template>
  </Modal>
</template>

<style scoped>
.trash-note { color: var(--muted); font-size: 1rem; }
.trash-bins { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.trash-bin { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; column-gap: 12px; padding: 12px; text-align: left; cursor: pointer; color: inherit;
  border: 2px solid var(--line); border-radius: 14px; background: transparent; }
.trash-bin.trash-on { border-color: var(--brand); background: color-mix(in srgb, var(--brand) 12%, transparent); }
.trash-bin.trash-off { opacity: 0.45; }
.trash-art { grid-row: 1 / span 2; }
.trash-name { align-self: end; font-size: 1rem; color: var(--muted); overflow-wrap: anywhere; }
.trash-facts { align-self: start; }
.trash-when { display: block; font-size: 1.35rem; font-weight: 700; line-height: 1.25; }
.trash-when.trash-soon { color: var(--alert); }
.trash-date { display: block; font-size: 0.95rem; color: var(--muted); font-variant-numeric: tabular-nums; }
.trash-calendar { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 5px; }
.trash-weekday { text-align: center; font-size: 0.9rem; font-weight: 500; color: var(--muted); }
.trash-day { min-height: 4.2rem; padding: 5px 6px; border-radius: 10px; border: 1px solid var(--line); display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.trash-day.trash-weekend { background: color-mix(in srgb, var(--muted) 7%, transparent); }
.trash-day.trash-past { opacity: 0.35; }
.trash-day.trash-full { border-color: color-mix(in srgb, var(--muted) 60%, transparent); }
.trash-day.trash-now { border: 2px solid var(--brand); padding: 4px 5px; }
.trash-number { display: flex; justify-content: space-between; gap: 4px; font-size: 0.95rem; white-space: nowrap; color: var(--muted); font-variant-numeric: tabular-nums; }
.trash-today { color: var(--brand); font-weight: 600; }
.trash-entry { display: flex; align-items: center; gap: 6px; min-width: 0; }
.trash-entry-name { display: none; font-size: 0.95rem; line-height: 1.15; overflow-wrap: anywhere; }
@media (min-width: 640px) {
  .trash-bins { grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); }
  .trash-day { min-height: 5.2rem; }
}
@media (min-width: 900px) { .trash-entry-name { display: inline; } }
@media (max-width: 639px) {
  /* narrow: bin and name side by side, the dates below over the full width */
  .trash-bin { column-gap: 8px; row-gap: 2px; padding: 10px; }
  .trash-art { grid-row: 1; }
  .trash-name { align-self: center; line-height: 1.2; }
  .trash-facts { grid-column: 1 / -1; }
  .trash-today { display: none; }
  .trash-calendar { gap: 3px; }
  .trash-day { padding: 4px; min-height: 3.6rem; }
  .trash-number { font-size: 0.8rem; }
}
</style>
