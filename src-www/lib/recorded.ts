/** The settings of a datapoint (`common` of its object): is a history adapter recording it? */
export function isRecorded(common: unknown): boolean {
  const custom = (common as { custom?: unknown } | null | undefined)?.custom;
  if (!custom || typeof custom !== "object") return false;
  return Object.entries(custom).some(([adapter, c]) => /^(history|influxdb|sql)\.\d+$/.test(adapter) && !!c && (c as { enabled?: unknown }).enabled !== false);
}
