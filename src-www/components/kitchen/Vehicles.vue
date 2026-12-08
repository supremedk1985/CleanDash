<script setup lang="ts">
/**
 * Vehicle tile: for every vehicle one line that answers "where is it?" — at home, in or near a place, driving or
 * parked and since when. The colour says the same at a glance: green at home, blue on the road, amber away.
 * The data comes from a file of a script of your own (features/vehicles.ts); when that file gets old the tile says so.
 */
import { computed, onMounted, onUnmounted, ref } from "vue";
import { clock, t } from "../../lib/i18n";
import { fromHome, isStale, vehicles, what, where, type Vehicle, type VehicleKind } from "../../features/vehicles";

const now = ref(new Date());
let timer: number | undefined;
onMounted(() => { timer = window.setInterval(() => (now.value = new Date()), 30_000); });
onUnmounted(() => clearInterval(timer));

const ICON: Record<VehicleKind, string> = {
  car: "mdi-car-side", camper: "mdi-rv-truck", bike: "mdi-bicycle", motorbike: "mdi-motorbike", trailer: "mdi-truck-trailer",
};
function colour(v: Vehicle): string {
  if (v.moving) return "text-sky-600 dark:text-sky-400";
  if (v.home) return "text-emerald-600 dark:text-emerald-400";
  return "text-amber-600 dark:text-amber-400";
}
const stale = computed(() => isStale(vehicles.value.stand, now.value.getTime()));
</script>

<template>
  <card data-test="vehicles">
    <template #title>
      <div class="flex items-center gap-2">
        <span class="mdi mdi-map-marker-outline text-sky-600 dark:text-sky-400" aria-hidden="true"></span>
        <span class="flex-1">{{ t("tileVehicles") }}</span>
      </div>
    </template>
    <template #content>
      <div v-if="stale || !vehicles.reachable"
           class="mb-2 px-3 py-1 rounded-lg text-sm bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400" data-test="vehicles-stale">
        <template v-if="vehicles.stand">{{ t("vehStale", { time: clock(vehicles.stand) }) }}</template>
        <template v-else>{{ t("vehNone") }}</template>
      </div>
      <div v-else-if="!vehicles.vehicles.length" class="text-sm text-gray-500 dark:text-gray-400">{{ t("vehNone") }}</div>
      <div v-for="(v, i) in vehicles.vehicles" :key="v.name" class="flex items-center gap-3" :class="{ 'veh-next': i > 0 }" data-test="vehicle">
        <span class="mdi veh-icon" :class="[ICON[v.kind], colour(v)]" aria-hidden="true"></span>
        <div class="min-w-0 flex-1">
          <div class="flex items-baseline justify-between gap-2">
            <span class="text-lg font-semibold truncate" data-test="vehicle-name">{{ v.name }}</span>
            <span class="text-base font-semibold text-right" :class="colour(v)" data-test="vehicle-where">{{ where(v) }}</span>
          </div>
          <div class="text-sm text-gray-500 dark:text-gray-400" data-test="vehicle-what">
            {{ what(v, now) }}<template v-if="fromHome(v)"> · {{ fromHome(v) }}</template>
          </div>
          <div v-if="v.battery !== null && v.battery < 20" class="text-sm text-amber-600 dark:text-amber-400">
            <span class="mdi mdi-battery-alert-variant-outline" aria-hidden="true"></span> {{ t("vehBattery", { n: Math.round(v.battery) }) }}
          </div>
        </div>
      </div>
    </template>
  </card>
</template>

<style scoped>
.veh-icon { font-size: 2.2rem; line-height: 1; }
.veh-next { margin-top: 0.7rem; padding-top: 0.7rem; border-top: 1px solid rgba(128, 128, 128, 0.25); }
</style>
