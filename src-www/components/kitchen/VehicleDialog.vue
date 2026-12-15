<script setup lang="ts">
/**
 * Trip window of the vehicle tile: map on the left, on the right the distances, the tracker and the trips of the last
 * weeks with the stops in between, newest first, grouped by day. Tapping a trip shows its route, tapping a stop shows
 * where it was. With more than one vehicle the tabs at the top switch between them.
 *
 * The file is fetched when the window opens or another vehicle is chosen, not on a timer: the map should not jump
 * while someone looks at it.
 */
import { computed, ref, watch } from "vue";
import Modal from "../ui/Modal.vue";
import VehicleMap from "./VehicleMap.vue";
import { rawConfig } from "../../lib/store";
import { clock, lang, t } from "../../lib/i18n";
import {
  duration, kmText, loadDetails, moment, placeShort, placeText, signalText, timeline, vehicles,
  type TimelineEntry, type VehicleDetails,
} from "../../features/vehicles";

const visible = defineModel<boolean>("visible", { default: false });
const props = defineProps<{ name: string }>();

const chosen = ref(props.name);
const details = ref<VehicleDetails | null>(null);
const failed = ref(false);
/** index into the timeline of the entry shown on the map */
const selected = ref(-1);
const now = ref(new Date());

const withDetails = computed(() => vehicles.value.vehicles.filter((v) => v.details));
const vehicle = computed(() => withDetails.value.find((v) => v.name === chosen.value) ?? null);
const entries = computed<TimelineEntry[]>(() => (details.value ? timeline(details.value, vehicle.value, now.value) : []));

async function load() {
  const v = vehicle.value;
  details.value = null;
  failed.value = false;
  selected.value = -1;
  if (!v) return;
  try {
    const d = await loadDetails(v.details);
    if (vehicle.value?.name !== v.name) return; // switched meanwhile
    details.value = d;
    // show the newest trip; when there is none, where it stands
    const list = timeline(d, v, now.value);
    const firstTrip = list.findIndex((e) => e.kind === "trip");
    selected.value = firstTrip >= 0 ? firstTrip : list.length ? 0 : -1;
  } catch {
    failed.value = true;
  }
}

watch(visible, (open) => {
  if (!open) return;
  now.value = new Date();
  chosen.value = props.name;
  void load();
}, { immediate: true }); // the window is loaded lazily and may arrive already open
watch(chosen, () => { if (visible.value) void load(); });

const shown = computed(() => entries.value[selected.value]);
const route = computed<[number, number][]>(() => (shown.value?.kind === "trip" ? shown.value.trip.route : []));
const gapStart = computed(() => shown.value?.kind === "trip" && shown.value.trip.gapKm !== null);
const spot = computed<[number, number] | null>(() => {
  const e = shown.value;
  if (e?.kind === "stop") return e.at;
  return details.value?.position ?? null;
});
const tiles = computed(() => (rawConfig.value.vehiclesMapTiles ?? "").trim());

/** first entry of each day carries the heading */
function heading(i: number): string {
  const e = entries.value[i];
  if (!e.day) return "";
  const before = entries.value.slice(0, i).reverse().find((x) => x.day);
  return before?.day === e.day ? "" : e.day;
}

function tripFacts(e: Extract<TimelineEntry, { kind: "trip" }>): string {
  const x = e.trip;
  const parts = [kmText(x.km), duration(x.to.getTime() - x.from.getTime())];
  if (x.gapKm !== null) parts.push(t("vehGap", { km: kmText(x.gapKm) }));
  if (x.avgSpeed !== null) parts.push(t("vehAvg", { n: Math.round(x.avgSpeed) }));
  if (x.maxSpeed !== null) parts.push(t("vehMax", { n: Math.round(x.maxSpeed) }));
  return parts.join(" · ");
}

function number(x: number, digits = 0): string {
  return x.toLocaleString(lang.value === "de" ? "de-DE" : "en-GB", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

const trackerLine = computed(() => {
  const tr = details.value?.tracker;
  if (!tr) return "";
  const parts: string[] = [];
  if (tr.battery !== null) {
    const volts = tr.volts !== null ? ` (${t("vehVolts", { v: number(tr.volts, 2) })})` : "";
    parts.push(t("vehBatteryShort", { n: Math.round(tr.battery) }) + volts);
  }
  if (tr.rssi !== null) parts.push(`${t("vehSignal", { word: signalText(tr.rssi) })} (${tr.rssi} dBm)`);
  if (tr.satellites !== null) parts.push(t("vehSatellites", { n: Math.round(tr.satellites) }));
  return parts.join(" · ");
});
</script>

<template>
  <Modal v-model:visible="visible" :title="t('vehDetails', { name: chosen })" width="68rem">
    <div v-if="withDetails.length > 1" class="tabs" data-test="vehicle-tabs">
      <button v-for="v in withDetails" :key="v.name" type="button" class="tab" :class="{ active: v.name === chosen }"
              @click="chosen = v.name">{{ v.name }}</button>
    </div>

    <div v-if="failed" class="text-sm text-red-600 dark:text-red-400" data-test="vehicle-details-error">{{ t("vehLoadError") }}</div>
    <div v-else-if="!details" class="text-sm text-gray-500 dark:text-gray-400">{{ t("vehLoading") }}</div>

    <div v-else class="veh-body" data-test="vehicle-details">
      <div class="veh-map-box">
        <VehicleMap :route="route" :spot="spot" :tiles="tiles" :gap-start="gapStart" />
        <div v-if="tiles === 'off'" class="text-xs text-gray-500 dark:text-gray-400 mt-1">{{ t("vehMapOff") }}</div>
      </div>

      <div class="veh-side">
        <div class="veh-sums" data-test="vehicle-sums">
          <div><div class="veh-sum-label">{{ t("vehWeek") }}</div><div class="veh-sum">{{ kmText(details.sums.week ?? 0) }}</div></div>
          <div><div class="veh-sum-label">{{ t("vehMonth") }}</div><div class="veh-sum">{{ kmText(details.sums.month ?? 0) }}</div></div>
          <div>
            <div class="veh-sum-label">{{ t("vehDays", { n: details.days }) }}</div>
            <div class="veh-sum">{{ kmText(details.sums.days ?? 0) }}</div>
            <div class="veh-sum-label">{{ t("vehTripCount", { n: details.sums.trips ?? details.trips.length }) }}</div>
          </div>
        </div>

        <div class="text-sm text-gray-500 dark:text-gray-400" data-test="vehicle-tracker">
          <span class="font-semibold">{{ t("vehTracker") }}:</span>&#32;<span>{{ [details.tracker.at ? t("vehLastReport", { time: moment(details.tracker.at, now) }) : "", trackerLine].filter(Boolean).join(" · ") }}</span>
        </div>

        <div class="veh-list" data-test="vehicle-timeline">
          <div v-if="!details.trips.length" class="text-sm text-gray-500 dark:text-gray-400 py-2" data-test="vehicle-no-trips">
            {{ t("vehNoTrips", { n: details.days }) }}
          </div>
          <template v-for="(e, i) in entries" :key="i">
            <div v-if="heading(i)" class="veh-day">{{ heading(i) }}</div>

            <button v-if="e.kind === 'trip'" type="button" class="veh-row" :class="{ 'veh-row-on': i === selected }"
                    data-test="vehicle-trip" @click="selected = i">
              <span class="mdi mdi-map-marker-path veh-row-icon text-sky-600 dark:text-sky-400" aria-hidden="true"></span>
              <span class="min-w-0 flex-1">
                <span class="veh-row-head">
                  <span class="tabular-nums">{{ clock(e.trip.from) }} – {{ e.trip.running ? t("vehRunning") : clock(e.trip.to) }}</span>
                  <span class="truncate">{{ placeShort(e.trip.start) }} → {{ placeShort(e.trip.end) }}</span>
                </span>
                <span class="veh-row-sub">{{ tripFacts(e) }}</span>
              </span>
            </button>

            <button v-else type="button" class="veh-row veh-stop" :class="{ 'veh-row-on': i === selected, 'veh-now': !e.to }"
                    data-test="vehicle-stop" @click="selected = i">
              <span class="mdi mdi-parking veh-row-icon" :class="e.to ? 'text-gray-400' : 'text-emerald-600 dark:text-emerald-400'" aria-hidden="true"></span>
              <span class="min-w-0 flex-1">
                <template v-if="!e.to">
                  <span class="veh-row-head"><span class="font-semibold">{{ t("vehNow") }}</span><span>{{ t("vehStandsAt", { place: placeText(e.place) }) }}</span></span>
                  <span v-if="e.from" class="veh-row-sub">{{ t("vehSinceFor", { time: moment(e.from, now), dur: duration(now.getTime() - e.from.getTime()) }) }}</span>
                </template>
                <span v-else class="veh-row-sub">
                  {{ t("vehStoodAt", { time: e.from ? duration(e.to.getTime() - e.from.getTime()) : "", place: placeText(e.place) }) }}
                </span>
              </span>
            </button>
          </template>
        </div>
      </div>
    </div>
  </Modal>
</template>

<style scoped>
.veh-body { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 16px; height: min(70vh, 40rem); }
@media (max-width: 760px) { .veh-body { grid-template-columns: 1fr; grid-template-rows: 16rem auto; height: auto; } }
.veh-map-box { display: flex; flex-direction: column; min-height: 16rem; }
.veh-map-box > :first-child { flex: 1; }
.veh-side { display: flex; flex-direction: column; gap: 10px; min-height: 0; }
.veh-sums { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--line); }
.veh-sum-label { font-size: 0.8rem; color: var(--muted); }
.veh-sum { font-size: 1.25rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.veh-list { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 2px; padding-right: 2px; }
.veh-day { margin-top: 8px; font-size: 0.8rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
.veh-row { display: flex; gap: 10px; align-items: flex-start; width: 100%; text-align: left; padding: 8px 10px; border: 0; border-radius: 10px; background: transparent; color: inherit; cursor: pointer; }
.veh-row-on { background: color-mix(in srgb, #0284c7 14%, transparent); }
.veh-row-icon { font-size: 1.3rem; line-height: 1.3rem; }
.veh-row-head { display: flex; gap: 10px; font-weight: 600; min-width: 0; }
.veh-row-sub { display: block; font-size: 0.875rem; color: var(--muted); }
.veh-stop { padding-top: 4px; padding-bottom: 4px; }
.veh-stop .veh-row-icon { font-size: 1.05rem; }
.veh-now { padding-top: 8px; padding-bottom: 8px; }
.veh-now .veh-row-icon { font-size: 1.3rem; }
</style>
