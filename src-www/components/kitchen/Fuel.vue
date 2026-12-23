<script setup lang="ts">
/** Fuel tile: the cheapest E10 and diesel, the last change and today's low. A tap opens all stations for that fuel. */
import { computed, ref } from "vue";
import { fuel, fuelLow, priceParts, type FuelKind } from "../../features/fuel";
import FuelIcon from "./FuelIcon.vue";
import FuelDialog from "./FuelDialog.vue";
import { istHandy } from "../../lib/phone";
import { clock, price, t } from "../../lib/i18n";

// Jede Sorte färbt sich nach IHREM Delta — vorher hing auch das Diesel-Icon
// am E10-Preis und war damit schlicht falsch.
const rows = computed(() => (["e10", "diesel"] as const).map((kind) => ({
  kind, name: kind === "e10" ? "E10" : "Diesel", entry: fuel.value[kind],
  colour: `var(${fuel.value[kind].delta <= 0 ? "--green" : "--red"})`, low: fuelLow.value[kind],
})));

const open = ref(false);
const kind = ref<FuelKind>("e10");
function show(k: FuelKind) { kind.value = k; open.value = true; }
</script>
<template>
  <div>
  <Card data-test="fuel">
    <template #content>
      <button v-for="(r, i) in rows" :key="r.kind" type="button" class="fuel-row" :class="{ 'mt-2': i }" :data-test="`fuel-${r.kind}`"
        :aria-label="t('fuelShow', { fuel: r.name })" @click="show(r.kind)">
        <span class="flex items-start gap-2">
          <span class="flex-1"><strong>{{ r.name }}</strong> {{ r.entry.station }}</span>
          <i v-if="i === 0" class="mdi mdi-chart-line text-2xl leading-none" style="color: var(--brand)" aria-hidden="true"></i>
        </span>
        <span class="flex">
          <span class="flex-none">
            <FuelIcon :size="istHandy ? 70 : 130" :color="r.colour" />
          </span>
          <span class="flex-1 pt-1 sm:pt-3 text-right">
            <span class="block text-4xl sm:text-6xl">{{ price(r.entry.price) }} €</span>
            <span class="block text-lg sm:text-2xl">{{ price(r.entry.delta, true) }} €</span>
            <span v-if="r.low" class="block text-sm text-gray-500 dark:text-gray-400" :data-test="`fuel-low-${r.kind}`">{{ t("fuelLowToday", { price: price(priceParts(r.low.price)[0]), time: clock(new Date(r.low.at)) }) }}</span>
          </span>
        </span>
      </button>
    </template>
  </Card>
  <FuelDialog v-model:visible="open" v-model:kind="kind" />
  </div>
</template>

<style scoped>
.fuel-row { display: block; width: 100%; padding: 0; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
</style>
