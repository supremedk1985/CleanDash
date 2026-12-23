<script setup lang="ts">
/** A dialog over the page. Closes on the backdrop, on Escape, with the X, and after a few idle minutes. */
import { nextTick, ref, watch } from "vue";
import { mdiClose } from "@mdi/js";
import Icon from "../Icon.vue";
import { beiRuhe } from "../../lib/idle";
import { t } from "../../lib/i18n";

const visible = defineModel<boolean>("visible", { default: false });
defineProps<{ title?: string; width?: string }>();
beiRuhe(() => (visible.value = false));

// Escape is heard by the dialog only while the focus is inside it, so the focus moves there when it opens
const box = ref<HTMLElement | null>(null);
watch(visible, async (open) => { if (open) { await nextTick(); box.value?.focus({ preventScroll: true }); } }, { immediate: true });
</script>

<template>
  <div v-if="visible" class="overlay" @click.self="visible = false" @keydown.esc="visible = false">
    <div ref="box" class="dialog" role="dialog" aria-modal="true" tabindex="-1" :style="width ? { width: `min(${width}, 100%)` } : undefined">
      <header class="dialog-head">
        <h2 class="dialog-title">{{ title }}</h2>
        <button type="button" class="icon-btn" :aria-label="t('close')" @click="visible = false"><Icon :path="mdiClose" /></button>
      </header>
      <slot />
    </div>
  </div>
</template>
