<script setup lang="ts">
/**
 * The map of the trip window: the chosen trip as a line with its start (green) and end, or one dot where the vehicle
 * stands. Map pictures come from `tiles` (OpenStreetMap unless configured otherwise); with tiles "off" only the line is
 * drawn, on a plain background — the shape of the route without sending anything out of the house.
 *
 * The attribution is plain text on purpose: a link would lead a kiosk tablet away from the dashboard.
 */
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

/** gapStart: the first leg of the route was not seen by the tracker — drawn dashed, as the straight line it is */
const props = defineProps<{ route: [number, number][]; spot: [number, number] | null; tiles: string; gapStart?: boolean }>();

const OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const box = ref<HTMLDivElement>();
let map: L.Map | undefined;
let layer: L.LayerGroup | undefined;
let resize: ResizeObserver | undefined;

function draw() {
  if (!map || !layer) return;
  layer.clearLayers();
  const line = props.route;
  if (line.length >= 2) {
    const seen = props.gapStart ? line.slice(1) : line;
    if (props.gapStart) L.polyline(line.slice(0, 2), { color: "#64748b", weight: 3, dashArray: "6 8" }).addTo(layer);
    if (seen.length >= 2) {
      L.polyline(seen, { color: "#ffffff", weight: 8, opacity: 0.8 }).addTo(layer);
      L.polyline(seen, { color: "#0284c7", weight: 5 }).addTo(layer);
    }
    L.circleMarker(line[0], { radius: 7, color: "#fff", weight: 2, fillColor: "#16a34a", fillOpacity: 1 }).addTo(layer);
    L.circleMarker(line[line.length - 1], { radius: 8, color: "#fff", weight: 2, fillColor: "#0f172a", fillOpacity: 1 }).addTo(layer);
    map.fitBounds(L.latLngBounds(line), { padding: [28, 28], maxZoom: 16, animate: false });
  } else if (props.spot) {
    L.circleMarker(props.spot, { radius: 9, color: "#fff", weight: 3, fillColor: "#d97706", fillOpacity: 1 }).addTo(layer);
    map.setView(props.spot, 15, { animate: false });
  }
}

onMounted(() => {
  if (!box.value) return;
  map = L.map(box.value, { zoomControl: true, attributionControl: true, zoomSnap: 1 });
  map.attributionControl.setPrefix(false);
  if (props.tiles !== "off") {
    L.tileLayer(props.tiles || OSM, { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
  }
  layer = L.layerGroup().addTo(map);
  map.setView([0, 0], 2);
  draw();
  // the dialog animates open and the list next to it changes height: keep the map filled and the route in view
  resize = new ResizeObserver(() => { map?.invalidateSize({ animate: false }); draw(); });
  resize.observe(box.value);
});

watch(() => [props.route, props.spot, props.gapStart], draw);

onBeforeUnmount(() => {
  resize?.disconnect();
  map?.remove();
  map = undefined;
});
</script>

<template>
  <div ref="box" class="veh-map" :class="{ 'veh-map-plain': tiles === 'off' }" data-test="vehicle-map"></div>
</template>

<style scoped>
.veh-map { width: 100%; height: 100%; min-height: 16rem; border-radius: 12px; overflow: hidden; z-index: 0; }
.veh-map-plain { background: color-mix(in srgb, var(--muted) 10%, transparent); }
.veh-map :deep(.leaflet-control-attribution) { font-size: 0.7rem; }
</style>

<style>
/* a dark map from the light pictures: invert, then turn the colours back so water stays blue (not scoped: it follows
   the theme on <html>) */
[data-theme="dark"] .veh-map .leaflet-tile-pane { filter: invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9); }
</style>
