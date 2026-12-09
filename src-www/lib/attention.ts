/**
 * For a host around the page -- a kiosk app or a wall frame that shows something else while nobody is in the room.
 *
 * `data-attention` on `<html>` names what the page wants seen right now: `timers` while a kitchen timer runs,
 * `notices` while a notice lies over the page, both separated by a blank. The attribute is absent while there is
 * nothing. The page itself does not use it; a host reads it and decides (for example: no photo frame while a timer
 * runs).
 */
export function attentionWords(noticeCount: number, timerRunning: boolean): string {
  return [timerRunning ? "timers" : "", noticeCount > 0 ? "notices" : ""].filter(Boolean).join(" ");
}

export function showAttention(root: Pick<Element, "setAttribute" | "removeAttribute">, words: string): void {
  if (words) root.setAttribute("data-attention", words);
  else root.removeAttribute("data-attention");
}

/**
 * The other way round: a kiosk app with a light sensor (or a camera) may tell the page how light the room is.
 *
 * `data-room-light="dim"` or `"bright"` on `<html>`; without the attribute the page knows nothing about the room. The
 * host fires a `roomlight` event on `window` after a change so that the page follows at once. Used by the theme
 * "room": dark in a dim room, light in a bright one; without a host it works like "auto".
 */
export function roomLight(root: Pick<Element, "getAttribute"> | undefined): "dim" | "bright" | null {
  const v = root?.getAttribute("data-room-light");
  return v === "dim" || v === "bright" ? v : null;
}
