/**
 * Copy with auto-clear. After CLEAR_AFTER_MS the clipboard is overwritten with an empty string.
 * Browsers only allow clipboard writes while the page has focus, so if the clear fails we retry the
 * moment the page is focused again.
 */
export const CLEAR_AFTER_MS = 20_000;

let timer: ReturnType<typeof setTimeout> | undefined;
let pending = false;

async function clearNow(): Promise<void> {
  try {
    await navigator.clipboard.writeText('');
    pending = false;
  } catch {
    pending = true;
  }
}

globalThis.addEventListener?.('focus', () => {
  if (pending) void clearNow();
});

export async function copySecret(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
  clearTimeout(timer);
  pending = false;
  timer = setTimeout(() => void clearNow(), CLEAR_AFTER_MS);
}

/** On lock: if we copied something recently, clear it now instead of waiting. */
export function clearIfRecent(): void {
  if (timer !== undefined) {
    clearTimeout(timer);
    timer = undefined;
    void clearNow();
  }
}
