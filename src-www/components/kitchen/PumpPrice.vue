<script setup lang="ts">
/** A price as on the pump: the tenth of a cent small and raised, "1,82⁹ €". */
import { computed } from "vue";
import { price } from "../../lib/i18n";
import { priceParts } from "../../features/fuel";
const props = defineProps<{ value: number }>();
const parts = computed(() => priceParts(props.value));
</script>

<template><span class="pump">{{ price(parts[0]) }}<sup>{{ parts[1] }}</sup> €</span></template>

<style scoped>
.pump { font-variant-numeric: tabular-nums; white-space: nowrap; }
.pump sup { top: 0; font-size: 0.55em; line-height: 0; vertical-align: 0.62em; margin-left: 0.05em; }
</style>
