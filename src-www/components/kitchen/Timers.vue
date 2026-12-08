<script setup lang="ts">
/**
 * Timer tile: every running timer of the chosen Echo devices with a large countdown, readable from across the room.
 * Shown only while a timer runs or has just finished (see features/timers.ts). Display only: timers are set and
 * stopped by voice, as always.
 */
import { clock, t } from "../../lib/i18n";
import { countdown, severalDevices, timerDeviceNames, timers, type TimerView } from "../../features/timers";

/** The device name, only when there are several devices to tell apart. */
function deviceName(x: TimerView): string { return severalDevices.value ? timerDeviceNames.value[x.device] ?? "" : ""; }
function heading(x: TimerView): string { return x.label || deviceName(x); }
</script>

<template>
  <card data-test="timers" :class="{ 'timer-finished': timers.some((x) => x.done) }">
    <template #title>
      <div class="flex items-center gap-2">
        <span class="mdi mdi-timer-outline text-sky-600 dark:text-sky-400" aria-hidden="true"></span>
        <span class="flex-1">{{ t("tileTimers") }}</span>
      </div>
    </template>
    <template #content>
      <div v-for="(x, i) in timers" :key="x.key" class="timer-row" :class="{ 'timer-next': i > 0 }" data-test="timer">
        <!-- an unnamed timer needs no line saying "Timer" again; with several devices the device name tells them apart -->
        <div v-if="heading(x)" class="flex items-baseline justify-between gap-2 text-sm text-gray-500 dark:text-gray-400">
          <span class="truncate text-xl font-semibold text-gray-700 dark:text-gray-200" data-test="timer-label">{{ heading(x) }}</span>
          <span v-if="x.label && deviceName(x)" class="whitespace-nowrap">{{ deviceName(x) }}</span>
        </div>
        <div v-if="x.done" class="timer-done text-emerald-600 dark:text-emerald-400" role="status" data-test="timer-done">
          <span class="mdi mdi-bell-ring" aria-hidden="true"></span> {{ t("timerDone") }}
        </div>
        <template v-else>
          <div class="timer-digits tabular-nums" role="timer" :aria-label="t('timerLeft', { time: countdown(x.left) })" data-test="timer-left">{{ countdown(x.left) }}</div>
          <div v-if="x.progress !== null" class="timer-bar" aria-hidden="true"><div class="timer-bar-fill" :style="{ width: x.progress * 100 + '%' }"></div></div>
          <div class="text-sm text-gray-500 dark:text-gray-400 mt-1">{{ t("timerEnds", { time: clock(new Date(x.endsAt)) }) }}</div>
        </template>
      </div>
    </template>
  </card>
</template>

<style scoped>
.timer-next { margin-top: 0.9rem; padding-top: 0.9rem; border-top: 1px solid rgba(128, 128, 128, 0.25); }
/* as large as the narrow right column allows, also with hours (1:02:03) */
.timer-digits { font-size: clamp(3rem, 5.2vw, 5.5rem); font-weight: 700; line-height: 1.05; letter-spacing: -0.02em; }
.timer-bar { height: 0.5rem; border-radius: 999px; background: rgba(128, 128, 128, 0.22); overflow: hidden; margin-top: 0.35rem; }
.timer-bar-fill { height: 100%; border-radius: 999px; background: #0ea5e9; transition: width 1s linear; }
.timer-done { font-size: clamp(2.2rem, 3.6vw, 3.6rem); font-weight: 700; line-height: 1.15; animation: timer-pulse 1.2s ease-in-out infinite; }
/* an outline, because the card's own shadow would swallow a ring */
.timer-finished { outline: 3px solid #10b981; outline-offset: -3px; }
@keyframes timer-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .timer-done { animation: none; } }
</style>
