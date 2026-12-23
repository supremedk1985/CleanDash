/**
 * Escape is heard by a dialog only while the focus is inside it, so the focus moves there when it opens — unless
 * something inside (a search field) has already taken it. Bind the returned ref to the dialog's box with tabindex="-1".
 */
import { nextTick, ref, watch, type Ref } from "vue";

export function focusWhenOpen(isOpen: () => boolean): Ref<HTMLElement | null> {
  const box = ref<HTMLElement | null>(null);
  watch(isOpen, async (open) => {
    if (!open) return;
    await nextTick();
    if (box.value && !box.value.contains(document.activeElement)) box.value.focus({ preventScroll: true });
  }, { immediate: true });
  return box;
}
