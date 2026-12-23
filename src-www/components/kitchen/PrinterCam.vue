<script setup lang="ts">
/** The printer's camera (printerWebcamUrl, an MJPEG stream) for the tile and its window; nothing when none is set. */
import { computed, onBeforeUnmount, ref } from "vue";
import { rawConfig } from "../../lib/store";
import { t } from "../../lib/i18n";

// Ein MJPEG-<img> meldet sich nie wieder, wenn der Stream abreißt — es bleibt einfach
// das letzte Bild stehen. Bei einem Fehler zeigen wir das an und versuchen es mit
// frischer URL (Cache-Buster) alle 15 s neu, solange das Bild gezeigt wird.
const url = computed(() => rawConfig.value.printerWebcamUrl ?? "");
const broken = ref(false);
const stream = ref(url.value);
let retry: ReturnType<typeof setTimeout> | null = null;

function failed() {
  broken.value = true;
  if (retry) clearTimeout(retry);
  retry = setTimeout(() => { stream.value = `${url.value}${url.value.includes("?") ? "&" : "?"}neu=${Date.now()}`; }, 15_000);
}
onBeforeUnmount(() => { if (retry) clearTimeout(retry); });
</script>

<template>
  <div v-if="url" class="w-full">
    <img v-show="!broken" :src="stream" :alt="t('printerCam')" class="block w-full" @error="failed" @load="broken = false" />
    <div v-if="broken" class="text-center text-sm py-6 text-gray-500 dark:text-gray-400" data-test="printer-cam-broken">
      <i class="mdi mdi-camera-off-outline text-2xl" aria-hidden="true"></i><br />{{ t("printerCamBroken") }}
    </div>
  </div>
</template>
