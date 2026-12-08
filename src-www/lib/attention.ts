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
