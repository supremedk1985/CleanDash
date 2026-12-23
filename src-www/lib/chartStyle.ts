/**
 * Colours and inks for the charts of the tiles' windows, light and dark. The series colours are used in this order and
 * stay with their entity; they were checked against the card colours of both themes for colour blindness and contrast.
 */
import { computed } from "vue";
import { isDark } from "./store";

const LIGHT = { series: ["#257de0", "#f47230", "#00b894", "#6a4ce2"], text: "#5d6e7b", strong: "#14212c", grid: "rgba(20, 33, 44, 0.09)", surface: "#fbfcfd", quiet: "#b6c3cd", good: "#2f9a5c" };
const DARK = { series: ["#338ced", "#e76624", "#00a888", "#9887ef"], text: "#8ea4b3", strong: "#e6f1f5", grid: "rgba(230, 241, 245, 0.10)", surface: "#15242f", quiet: "#4a6172", good: "#3fb872" };

export const chartStyle = computed(() => (isDark.value ? DARK : LIGHT));

/** "#257de0" with an opacity, for the wash below a line. */
export function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

const family = "Roboto, system-ui, sans-serif";
/** The part every line or bar chart here has in common. */
export function chartBase() {
  const c = chartStyle.value;
  return {
    responsive: true, maintainAspectRatio: false, animation: false as const, font: { family, size: 13 },
    interaction: { mode: "nearest" as const, axis: "x" as const, intersect: false },
    plugins: {
      legend: { display: false, position: "bottom" as const, align: "start" as const, labels: { color: c.strong, usePointStyle: true, boxWidth: 9, boxHeight: 9, padding: 16, font: { family, size: 14 } } },
      tooltip: { backgroundColor: c.strong, titleColor: c.surface, bodyColor: c.surface, padding: 10, cornerRadius: 8, titleFont: { family, size: 13 }, bodyFont: { family, size: 15 }, usePointStyle: true, boxPadding: 5 },
    },
  };
}
