import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;

/** Puts a component on an empty page. */
export function show(content: ReactNode): HTMLElement {
  act(() => root?.unmount());
  document.body.innerHTML = '<div></div>';
  const page = document.body.firstElementChild as HTMLElement;
  root = createRoot(page);
  act(() => root!.render(content));
  return page;
}

const nameOf = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim();

/** The first element of a kind with this name. Fails with the names there are. */
export function byName(selector: string, name: string | RegExp): HTMLElement {
  const all = [...document.querySelectorAll<HTMLElement>(selector)];
  const found = all.find((el) => (typeof name === 'string' ? nameOf(el) === name : name.test(nameOf(el))));
  if (!found) throw new Error(`No ${selector} called ${String(name)}. There are: ${all.map(nameOf).join(' | ')}`);
  return found;
}

export const click = (el: HTMLElement) => act(() => el.click());

export function type(el: HTMLTextAreaElement | HTMLInputElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!;
  act(() => {
    set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
