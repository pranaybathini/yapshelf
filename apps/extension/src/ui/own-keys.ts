/**
 * Keeps keys pressed in one of our boxes away from the page. They stop at the window, before any
 * listener on the page's document: some sites write every key and paste into their message box, or
 * keep Escape for their own menus. Nothing else hears these events, so `onKey` handles the keys.
 */
export function ownKeys(host: HTMLElement, onKey: (e: KeyboardEvent) => void, signal: AbortSignal): void {
  const guard = (e: Event) => {
    if (e.target !== host) return;
    e.stopImmediatePropagation();
    if (e instanceof KeyboardEvent && e.type === 'keydown' && e.isTrusted && !e.isComposing) onKey(e);
  };
  for (const type of ['keydown', 'keypress', 'keyup', 'beforeinput', 'paste'])
    window.addEventListener(type, guard, { capture: true, signal });
}
