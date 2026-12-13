/**
 * Tiny DOM helpers. Everything is built with createElement and textContent, never innerHTML, so
 * user data (seed names, phrases, notes) can't become markup. The CSP also requires Trusted Types
 * for script sinks, so an accidental innerHTML would throw.
 */

type Child = Node | string | number | null | undefined | false;
type Handler = (ev: Event) => void;

export interface Props {
  class?: string;
  text?: string;
  /** Plain attributes. `style` and `on*` are refused; use classes and `on` instead. */
  attrs?: Record<string, string | number | boolean | undefined>;
  on?: Record<string, Handler>;
  /** CSS custom properties, set through the CSSOM (allowed by `style-src 'self'`). */
  vars?: Record<string, string | number>;
}

function applyAttrs(el: Element, attrs: Props['attrs']): void {
  if (!attrs) return;
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'style' || /^on/i.test(k)) throw new Error(`refusing attribute ${k}`);
    if (v === undefined || v === false) continue;
    el.setAttribute(k, v === true ? '' : String(v));
  }
}

function applyProps(el: HTMLElement | SVGElement, p: Props): void {
  if (p.class) el.setAttribute('class', p.class);
  if (p.text !== undefined) el.textContent = p.text;
  applyAttrs(el, p.attrs);
  for (const [ev, fn] of Object.entries(p.on ?? {})) el.addEventListener(ev, fn);
  for (const [k, v] of Object.entries(p.vars ?? {})) el.style.setProperty(`--${k}`, String(v));
}

function append(el: Node, children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  applyProps(el, props);
  append(el, children);
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

export function s<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number | undefined> = {},
  ...children: Child[]
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  applyAttrs(el, attrs);
  append(el, children);
  return el;
}

export function clear(el: Element): void {
  el.replaceChildren();
}

/** Restart a CSS animation class on an element. */
export function replay(el: Element, cls: string): void {
  el.classList.remove(cls);
  void (el as HTMLElement).getBoundingClientRect();
  el.classList.add(cls);
}

export const reducedMotion = (): boolean => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Let the browser paint (e.g. a "working" state) before a long synchronous job like Argon2id. */
export function nextPaint(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
}

let uid = 0;
export const nextId = (prefix: string): string => `${prefix}-${++uid}`;
