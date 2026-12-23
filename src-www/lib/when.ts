/** Moments and durations in words, shared by the tiles and their windows. */
import { clock, lang, t } from "./i18n";

const locale = () => (lang.value === "de" ? "de-DE" : "en-GB");
const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();

/** A moment, as short as it stays unambiguous: "14:10" today, "Fr 18:15" this week, "26.10." before that. */
export function moment(d: Date, now: Date): string {
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (days <= 0) return clock(d);
  // some engines write "Fr.", some "Fr": always without the dot
  if (days < 7) return `${d.toLocaleDateString(locale(), { weekday: "short" }).replace(/\.$/, "")} ${clock(d)}`;
  return d.toLocaleDateString(locale(), d.getFullYear() === now.getFullYear() ? { day: "2-digit", month: "2-digit" } : { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** "7 min", "1 Std. 05 min", "2 Tage 14 Std." */
export function duration(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 60) return t("durMin", { m: min });
  const h = Math.floor(min / 60), m = min % 60;
  if (h < 24) return m ? t("durHourMin", { h, m: String(m).padStart(2, "0") }) : t("durHour", { h });
  const d = Math.floor(h / 24), hh = h % 24;
  // after a week the hours are noise
  return hh && d < 7 ? t("durDayHour", { d, h: hh, days: d === 1 ? t("day1") : t("dayN") }) : t("durDay", { d, days: d === 1 ? t("day1") : t("dayN") });
}

/** Heading of a day in a list: "Heute", "Gestern", "Sa, 12.12." */
export function dayLabel(d: Date, now: Date): string {
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (days === 0) return t("today");
  if (days === 1) return t("yesterday");
  return d.toLocaleDateString(locale(), { weekday: "short", day: "2-digit", month: "2-digit" }).replace(/\.,/, ",");
}
