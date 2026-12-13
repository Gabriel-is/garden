/** Reusable pieces: sheets, confirmations, toasts, passphrase fields, the policy editor, seed chips. */
import { canonicalPolicy, DEFAULT_POLICY, entropyBits, MAX_LENGTH, MIN_LENGTH, type ClassRule, type Policy } from '../core';
import { copySecret } from './clipboard';
import { h, nextId, replay } from './dom';
import { icon, type IconName } from './icons';
import { safeColor } from './plant';
import { estimate, MIN_SCORE } from './strength';

// ---------- buttons ----------

export function button(
  label: string,
  onClick: (ev: Event) => void,
  opts: { kind?: 'primary' | 'secondary' | 'ghost' | 'danger'; icon?: IconName; type?: 'button' | 'submit'; aria?: string; iconOnly?: boolean } = {},
): HTMLButtonElement {
  const b = h(
    'button',
    {
      class: `btn btn-${opts.kind ?? 'secondary'}${opts.iconOnly ? ' btn-icon' : ''}`,
      attrs: { type: opts.type ?? 'button', 'aria-label': opts.aria ?? (opts.iconOnly ? label : undefined), title: opts.iconOnly ? label : undefined },
      on: { click: onClick },
    },
    opts.icon ? icon(opts.icon, 18) : null,
    opts.iconOnly ? null : h('span', { text: label }),
  );
  return b;
}

/** Show a busy state on a button while `job` runs. Paints first, because Argon2id blocks the thread. */
export async function busy<T>(btn: HTMLButtonElement, label: string, job: () => Promise<T>): Promise<T> {
  const old = [...btn.childNodes];
  btn.disabled = true;
  btn.classList.add('is-busy');
  btn.replaceChildren(h('span', { class: 'spinner', attrs: { 'aria-hidden': 'true' } }), h('span', { text: label }));
  await new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 40)));
  try {
    return await job();
  } finally {
    btn.disabled = false;
    btn.classList.remove('is-busy');
    btn.replaceChildren(...old);
  }
}

// ---------- toasts ----------

let toastHost: HTMLElement | null = null;
export function toast(msg: string, kind: 'info' | 'error' | 'success' = 'info'): void {
  if (!toastHost) {
    toastHost = h('div', { class: 'toasts', attrs: { role: 'status', 'aria-live': 'polite' } });
    document.body.appendChild(toastHost);
  }
  const t = h('div', { class: `toast toast-${kind}`, text: msg });
  toastHost.appendChild(t);
  while (toastHost.children.length > 2) toastHost.firstElementChild!.remove();
  setTimeout(() => t.classList.add('out'), 3200);
  setTimeout(() => t.remove(), 3700);
}

// ---------- sheets ----------

export interface Sheet {
  dialog: HTMLDialogElement;
  body: HTMLElement;
  close: () => void;
}

export function openSheet(title: string, opts: { onClose?: () => void; className?: string } = {}): Sheet {
  const titleId = nextId('sheet-title');
  const body = h('div', { class: 'sheet-body' });
  const dialog = h('dialog', { class: `sheet ${opts.className ?? ''}`, attrs: { 'aria-labelledby': titleId } });
  const close = () => {
    if (!dialog.open) return;
    dialog.classList.add('closing');
    setTimeout(() => dialog.close(), 180);
  };
  dialog.append(
    h(
      'div',
      { class: 'sheet-card' },
      h('div', { class: 'sheet-grabber', attrs: { 'aria-hidden': 'true' } }),
      h('header', { class: 'sheet-head' }, h('h2', { text: title, attrs: { id: titleId } }), button('Close', close, { kind: 'ghost', icon: 'x', iconOnly: true })),
      body,
    ),
  );
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    opts.onClose?.();
  });
  document.body.appendChild(dialog);
  dialog.showModal();
  return { dialog, body, close };
}

export function closeAllSheets(): void {
  for (const d of document.querySelectorAll<HTMLDialogElement>('dialog.sheet')) {
    d.close();
    d.remove();
  }
}

export function confirmAction(o: { title: string; body: string; confirm: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    let answer = false;
    const sh = openSheet(o.title, { className: 'sheet-small', onClose: () => resolve(answer) });
    sh.body.append(
      h('p', { class: 'lead', text: o.body }),
      h(
        'div',
        { class: 'actions' },
        button('Cancel', () => sh.close(), { kind: 'secondary' }),
        button(
          o.confirm,
          () => {
            answer = true;
            sh.close();
          },
          { kind: o.danger ? 'danger' : 'primary' },
        ),
      ),
    );
  });
}

// ---------- form bits ----------

export function field(label: string, control: HTMLElement, hint?: string): HTMLElement {
  const id = control.id || nextId('f');
  control.id = id;
  return h('div', { class: 'field' }, h('label', { text: label, attrs: { for: id } }), control, hint ? h('p', { class: 'hint', text: hint }) : null);
}

export function errorLine(): HTMLParagraphElement & { show: (msg: string) => void; hide: () => void } {
  const p = h('p', { class: 'error', attrs: { role: 'alert', hidden: true } }) as HTMLParagraphElement & {
    show: (msg: string) => void;
    hide: () => void;
  };
  p.show = (msg) => {
    p.textContent = msg;
    p.hidden = false;
    replay(p, 'shake');
  };
  p.hide = () => {
    p.hidden = true;
  };
  return p;
}

export function passphraseInput(
  label: string,
  autocomplete: 'new-password' | 'current-password',
): { el: HTMLElement; input: HTMLInputElement; setShown: (show: boolean) => void } {
  const input = h('input', {
    class: 'input',
    attrs: { type: 'password', autocomplete, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', required: true },
  });
  const setShown = (show: boolean) => {
    input.type = show ? 'text' : 'password';
    toggle.replaceChildren(icon(show ? 'eyeOff' : 'eye', 18));
    toggle.setAttribute('aria-label', show ? 'Hide passphrase' : 'Show passphrase');
    toggle.setAttribute('aria-pressed', String(show));
  };
  const toggle = button('Show passphrase', () => setShown(input.type === 'password'), { kind: 'ghost', icon: 'eye', iconOnly: true });
  toggle.setAttribute('aria-pressed', 'false');
  const id = nextId('pw');
  input.id = id;
  const el = h('div', { class: 'field' }, h('label', { text: label, attrs: { for: id } }), h('div', { class: 'input-wrap' }, input, toggle));
  return { el, input, setShown };
}

export function strengthMeter(input: HTMLInputElement): HTMLElement {
  const bars = Array.from({ length: 4 }, () => h('span', { class: 'seg' }));
  const label = h('span', { class: 'meter-label' });
  const hint = h('span', { class: 'meter-hint' });
  const el = h('div', { class: 'meter', attrs: { 'data-score': '-1', 'aria-live': 'polite' } }, h('div', { class: 'meter-bars' }, ...bars), h('div', { class: 'meter-text' }, label, hint));
  const update = () => {
    if (!input.value) {
      el.dataset.score = '-1';
      label.textContent = 'Passphrase strength';
      hint.textContent = 'A few random words beat clever symbols.';
      return;
    }
    const st = estimate(input.value);
    el.dataset.score = String(st.score);
    label.textContent = `${st.label} · about ${st.bits} bits`;
    hint.textContent = st.score >= MIN_SCORE ? `${st.hint} Guessing it would take about ${st.crackTime}.`.trim() : st.hint;
  };
  input.addEventListener('input', update);
  update();
  return el;
}

// ---------- policy editor ----------

const CLASS_LABELS: [keyof Policy & ('lower' | 'upper' | 'digits' | 'symbols'), string, string][] = [
  ['lower', 'Lowercase', 'a–z'],
  ['upper', 'Uppercase', 'A–Z'],
  ['digits', 'Digits', '0–9'],
  ['symbols', 'Symbols', '!#%'],
];
const RULES: [ClassRule, string][] = [
  ['off', 'Off'],
  ['on', 'Allowed'],
  ['required', 'Required'],
];

export function policySummary(p: Policy): string {
  const glyph = { lower: 'a', upper: 'A', digits: '1', symbols: '#' } as const;
  const classes = CLASS_LABELS.filter(([k]) => p[k] !== 'off')
    .map(([k]) => glyph[k])
    .join('');
  return `${p.length} · ${classes}`;
}

export function samePolicy(a: Policy, b: Policy): boolean {
  return JSON.stringify(canonicalPolicy(a)) === JSON.stringify(canonicalPolicy(b));
}

export const PRESETS: [string, Partial<Policy>][] = [
  ['Default', { ...DEFAULT_POLICY }],
  ['No symbols', { length: 24, lower: 'required', upper: 'required', digits: 'required', symbols: 'off' }],
  ['Simple symbols', { length: 24, lower: 'required', upper: 'required', digits: 'required', symbols: 'required', symbolSet: '!#$%&*+-=?@_' }],
  ['PIN', { length: 6, lower: 'off', upper: 'off', digits: 'required', symbols: 'off' }],
];

export function policyEditor(initial: Policy, onChange: (p: Policy | null, error?: string) => void): HTMLElement {
  let cur: Policy = { ...initial };
  const err = errorLine();
  const bits = h('span', { class: 'bits' });
  const length = h('input', { class: 'range', attrs: { type: 'range', min: MIN_LENGTH, max: 64, step: 1, 'aria-label': 'Length' } });
  const lengthNum = h('input', { class: 'input input-num', attrs: { type: 'number', min: MIN_LENGTH, max: MAX_LENGTH, 'aria-label': 'Length (number)' } });
  const symbols = h('input', { class: 'input mono', attrs: { type: 'text', spellcheck: 'false', 'aria-label': 'Allowed symbols' } });
  const symbolsRow = h(
    'div',
    { class: 'field symbols-row' },
    h('label', { text: 'Allowed symbols', attrs: { for: (symbols.id = nextId('sym')) } }),
    h('div', { class: 'input-wrap' }, symbols, button('All', () => set({ symbolSet: DEFAULT_POLICY.symbolSet }), { kind: 'ghost' })),
  );
  const radios = new Map<string, HTMLInputElement>();
  const group = nextId('pol');

  const classRows = CLASS_LABELS.map(([k, label, sample]) =>
    h(
      'fieldset',
      { class: 'class-row' },
      h('legend', {}, h('span', { text: label }), h('span', { class: 'sample mono', text: sample })),
      h(
        'div',
        { class: 'segmented' },
        ...RULES.map(([rule, text]) => {
          const id = nextId('r');
          const r = h('input', { attrs: { type: 'radio', name: `${group}-${k}`, id, value: rule }, on: { change: () => set({ [k]: rule }) } });
          radios.set(`${k}:${rule}`, r);
          return h('span', { class: 'seg-opt' }, r, h('label', { text: text, attrs: { for: id } }));
        }),
      ),
    ),
  );

  const presets = h(
    'div',
    { class: 'presets', attrs: { role: 'group', 'aria-label': 'Presets' } },
    ...PRESETS.map(([name, p]) => button(name, () => set({ ...DEFAULT_POLICY, ...p }), { kind: 'ghost' })),
  );

  function sync(): void {
    length.value = String(Math.min(cur.length, 64));
    lengthNum.value = String(cur.length);
    symbols.value = cur.symbolSet;
    symbolsRow.hidden = cur.symbols === 'off';
    for (const [k] of CLASS_LABELS) for (const [rule] of RULES) radios.get(`${k}:${rule}`)!.checked = cur[k] === rule;
  }

  function set(patch: Partial<Policy>): void {
    const next = { ...cur, ...patch };
    if (patch.symbols && patch.symbols !== 'off' && !next.symbolSet) next.symbolSet = DEFAULT_POLICY.symbolSet;
    try {
      const p = canonicalPolicy(next);
      cur = p;
      err.hide();
      bits.textContent = `≈ ${Math.floor(entropyBits(p))} bits`;
      onChange(p);
    } catch (e) {
      cur = next;
      err.show((e as Error).message);
      bits.textContent = '';
      onChange(null, (e as Error).message);
    }
    sync();
  }

  length.addEventListener('input', () => set({ length: Number(length.value) }));
  lengthNum.addEventListener('change', () => set({ length: Number(lengthNum.value) }));
  symbols.addEventListener('change', () => set({ symbolSet: symbols.value }));

  const el = h(
    'div',
    { class: 'policy-editor' },
    presets,
    h('div', { class: 'length-row' }, h('label', { text: 'Length', attrs: { for: (lengthNum.id = nextId('len')) } }), length, lengthNum),
    ...classRows,
    symbolsRow,
    h('div', { class: 'policy-foot' }, bits),
    err,
  );
  sync();
  bits.textContent = `≈ ${Math.floor(entropyBits(canonicalPolicy(cur)))} bits`;
  return el;
}

// ---------- seed chips ----------

export interface ChainOption {
  id: string;
  name: string;
  emoji: string;
  color: string;
  locked: boolean;
}

/** Pick an ordered chain of seeds. One seed is the common case; more than one shows the order. */
export function chainPicker(options: ChainOption[], selected: string[], onChange: (chain: string[]) => void): HTMLElement {
  let chain = selected.filter((id) => options.some((o) => o.id === id));
  const el = h('div', { class: 'chips', attrs: { role: 'group', 'aria-label': 'Seeds' } });
  const render = () => {
    el.replaceChildren(
      ...options.map((o) => {
        const pos = chain.indexOf(o.id);
        const b = h(
          'button',
          {
            class: 'chip',
            attrs: { type: 'button', 'aria-pressed': String(pos >= 0), 'data-seed': o.id, title: o.locked ? `${o.name} (locked)` : o.name },
            vars: { c: safeColor(o.color) },
            on: {
              click: () => {
                if (pos >= 0) {
                  if (chain.length === 1) return;
                  chain = chain.filter((x) => x !== o.id);
                } else chain = [...chain, o.id];
                render();
                onChange(chain);
              },
            },
          },
          h('span', { class: 'chip-emoji', text: o.emoji }),
          h('span', { class: 'chip-name', text: o.name }),
          o.locked ? icon('lock', 13) : null,
          chain.length > 1 && pos >= 0 ? h('span', { class: 'chip-order', text: String(pos + 1) }) : null,
        );
        return b;
      }),
    );
  };
  render();
  return el;
}

// ---------- secret display ----------

const MASK = '•'.repeat(12);

/**
 * Shows a derived password, hidden by default. The mask is always 12 dots, whatever the real
 * length, so a glance at the screen doesn't reveal it.
 */
export function secretView(secret: string): { el: HTMLElement; toggle: HTMLButtonElement; hide: () => void } {
  const text = h('code', { class: 'secret-text masked', text: MASK, attrs: { 'aria-label': 'Password hidden' } });
  let shown = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const render = () => {
    clearTimeout(timer);
    if (!shown) {
      text.replaceChildren(MASK);
      text.className = 'secret-text masked';
      text.setAttribute('aria-label', 'Password hidden');
    } else {
      text.className = 'secret-text';
      text.removeAttribute('aria-label');
      text.replaceChildren(
        ...[...secret].map((ch) => h('span', { class: /[0-9]/.test(ch) ? 'ch-d' : /[A-Za-z]/.test(ch) ? 'ch-l' : 'ch-s', text: ch })),
      );
      timer = setTimeout(hide, 30_000);
    }
    toggle.replaceChildren(icon(shown ? 'eyeOff' : 'eye', 18));
    toggle.setAttribute('aria-label', shown ? 'Hide password' : 'Show password');
    toggle.setAttribute('aria-pressed', String(shown));
  };
  const hide = () => {
    shown = false;
    render();
  };
  const toggle = button(
    'Show password',
    () => {
      shown = !shown;
      render();
    },
    { kind: 'ghost', icon: 'eye', iconOnly: true },
  );
  render();
  return { el: h('div', { class: 'secret' }, text), toggle, hide };
}

/** A copy button with a 20-second ring that shows when the clipboard will be cleared. */
export function copyButton(getSecret: () => Promise<string | null>, onCopied: () => void, label = 'Copy'): HTMLButtonElement {
  const ring = h('span', { class: 'copy-ring', attrs: { 'aria-hidden': 'true' } });
  const text = h('span', { text: label });
  const b = h(
    'button',
    {
      class: 'btn btn-primary btn-copy',
      attrs: { type: 'button' },
      on: {
        click: async () => {
          try {
            const secret = await getSecret();
            if (secret === null) return;
            await copySecret(secret);
            text.textContent = 'Copied';
            replay(ring, 'run');
            b.classList.add('copied');
            onCopied();
            setTimeout(() => {
              text.textContent = label;
              b.classList.remove('copied');
            }, 1800);
          } catch (e) {
            toast(`Couldn't copy: ${(e as Error).message}`, 'error');
          }
        },
      },
    },
    icon('copy', 18),
    text,
    ring,
  );
  return b;
}
