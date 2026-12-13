/**
 * The garden app: screens (welcome, unlock, flower reveal, garden) and the sheets that hang off it.
 * State is one unlocked Vault at a time. Every change is sealed and written to IndexedDB at once.
 */
import { DEFAULT_POLICY, entropyBits, normalizePhrase, type Policy } from '../core';
import { BoxError, LockedError, MAX_IMAGE_CHARS, MIN_PASSPHRASE_CHARS, parseBox, Vault, type Box, type LockedGroupInfo, type SeedMeta, type Site } from '../vault';
import { clearIfRecent } from './clipboard';
import {
  busy,
  button,
  chainPicker,
  closeAllSheets,
  confirmAction,
  copyButton,
  errorLine,
  field,
  openSheet,
  passphraseInput,
  policyEditor,
  policySummary,
  samePolicy,
  secretView,
  strengthMeter,
  toast,
  type ChainOption,
} from './components';
import { h, nextId, replay } from './dom';
import { describeFlower, drawBud, drawFlower } from './flower';
import { icon } from './icons';
import { IdleLock } from './idle';
import { EMOJI, PALETTE, randomSeedLook } from './names';
import { drawPlant, safeColor } from './plant';
import { AUTO_LOCK_CHOICES, DEFAULT_SETTINGS, eraseVault, loadSettings, loadVault, requestPersistence, saveSettings, saveVault, type Settings } from './store';
import { estimate, MIN_SCORE, suggestPassphrase } from './strength';

let vault: Vault | null = null;
let settings: Settings = { ...DEFAULT_SETTINGS };
const idle = new IdleLock(DEFAULT_SETTINGS.autoLockMinutes, () => lockNow('idle'));

const root = (): HTMLElement => document.getElementById('app')!;

function need(): Vault {
  if (!vault || vault.isLocked) throw new Error('the garden is locked');
  return vault;
}

function mount(screen: HTMLElement, focus?: HTMLElement): void {
  root().replaceChildren(screen);
  window.scrollTo(0, 0);
  focus?.focus();
}

function message(e: unknown): string {
  if (e instanceof BoxError) return e.message.startsWith('wrong passphrase') ? "That passphrase didn't open it." : capital(e.message) + '.';
  const m = e instanceof Error ? e.message : String(e);
  return capital(m.replace(/\.$/, '')) + '.';
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---------- persistence ----------

let saving: Promise<void> = Promise.resolve();
/** True while a change hasn't been sealed yet. */
let dirty = false;

/** Tabs of the same garden tell each other when they save, so a stale tab can't overwrite a newer vault. */
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('walled-garden') : null;
channel?.addEventListener('message', (e: MessageEvent) => {
  if (e.data === 'saved' && vault) lockNow('other-tab');
});

function enqueue(job: () => Promise<void>): Promise<void> {
  saving = saving.then(job).catch((e: unknown) => toast(`Couldn't save: ${message(e)}`, 'error'));
  return saving;
}

async function store(box: Promise<Box>): Promise<void> {
  await saveVault(await box);
  channel?.postMessage('saved');
}

/**
 * Seal and store. Saves run one after another so an older state never overwrites a newer one.
 * The seal happens when the save runs, so it captures every change made before it.
 */
function persist(): Promise<void> {
  dirty = true;
  const v = vault;
  return enqueue(async () => {
    if (!v || v.isLocked || !dirty) return;
    dirty = false;
    await store(v.seal());
  });
}

// ---------- session ----------

function startSession(v: Vault): void {
  vault = v;
  dirty = false;
  idle.minutes = settings.autoLockMinutes;
  idle.start();
}

export function lockNow(reason: 'manual' | 'idle' | 'hidden' | 'other-tab'): void {
  if (!vault) return;
  idle.stop();
  const v = vault;
  vault = null;
  if (!v.isLocked) {
    // A change whose save hasn't run yet would be lost once the keys are wiped. Vault.seal() takes
    // its snapshot synchronously, so start it before lock() and let the save finish afterwards.
    if (dirty && reason !== 'other-tab') {
      dirty = false;
      const snapshot = v.seal();
      void enqueue(() => store(snapshot));
    }
    v.relockAll();
    v.lock();
  }
  dirty = false;
  current = null;
  clearIfRecent();
  closeAllSheets();
  root().replaceChildren();
  const note =
    reason === 'idle'
      ? `Locked after ${plural(settings.autoLockMinutes, 'minute')} without activity.`
      : reason === 'other-tab'
        ? 'The garden changed in another tab, so this one locked. Unlock to see the latest.'
        : undefined;
  void saving.then(loadVault).then((box) => {
    if (vault) return;
    if (box) showUnlock(box, note);
    else showWelcome();
  });
}

export async function boot(): Promise<void> {
  settings = await loadSettings();
  const box = await loadVault();
  if (box) showUnlock(box);
  else showWelcome();
}

// ---------- welcome / create ----------

function brandHero(title: string, lede: string): HTMLElement {
  return h('div', { class: 'hero' }, h('div', { class: 'hero-art' }, drawBud(132)), h('h1', { text: title }), h('p', { class: 'lede', text: lede }));
}

function showWelcome(): void {
  const pass = passphraseInput('Master passphrase', 'new-password');
  const again = passphraseInput('Type it again', 'new-password');
  const meter = strengthMeter(pass.input);
  const err = errorLine();
  const create = button('Create my garden', () => {}, { kind: 'primary', type: 'submit' });
  const suggest = button(
    'Suggest a passphrase',
    () => {
      const p = suggestPassphrase();
      pass.input.value = p;
      again.input.value = p;
      pass.setShown(true);
      pass.input.dispatchEvent(new Event('input'));
      toast('Write it down somewhere safe until you know it by heart.');
    },
    { kind: 'ghost', icon: 'dice' },
  );

  const form = h(
    'form',
    { class: 'card create', attrs: { novalidate: true, 'aria-label': 'Create your garden' } },
    h('h2', { text: 'Plant your garden' }),
    h('p', {
      class: 'muted',
      text: 'Your master passphrase unlocks the garden on this device. You can change it later without changing a single password.',
    }),
    pass.el,
    meter,
    again.el,
    err,
    h('div', { class: 'actions split' }, suggest, create),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hide();
    const p = pass.input.value;
    if ([...p.normalize('NFKC')].length < MIN_PASSPHRASE_CHARS) return err.show(`Use at least ${MIN_PASSPHRASE_CHARS} characters. A few random words work best.`);
    if (estimate(p).score < MIN_SCORE) return err.show('That passphrase is too easy to guess. Add a word or two, or tap “Suggest a passphrase”.');
    if (p !== again.input.value) return err.show("The two passphrases don't match.");
    try {
      const v = await busy(create, 'Planting…', () => Vault.create(p));
      pass.input.value = again.input.value = '';
      startSession(v);
      await requestPersistence();
      await persist();
      showReveal('create', showGarden);
    } catch (ex) {
      err.show(message(ex));
    }
  });

  const screen = h(
    'section',
    { class: 'screen welcome' },
    brandHero('Walled Garden', 'Passwords that grow from seeds only you hold. Nothing leaves this device.'),
    form,
    h('div', { class: 'below' }, button('I have a backup file', () => openRestoreSheet(false), { kind: 'ghost', icon: 'upload' })),
    h(
      'p',
      { class: 'toy-note' },
      h('strong', { text: "It's a toy, for now. " }),
      "It's new and hasn't had an outside security audit. There are no accounts by design: your garden lives only in this browser, so keep a backup.",
    ),
    h(
      'ul',
      { class: 'promises' },
      h('li', {}, icon('shield', 16), 'No server, no account'),
      h('li', {}, icon('eyeOff', 16), 'No tracking'),
      h('li', {}, icon('check', 16), 'Works offline'),
    ),
  );
  mount(screen, pass.input);
}

// ---------- flower reveal ----------

function showReveal(mode: 'create' | 'unlock' | 'changed', next: () => void): void {
  const fp = need().fingerprint;
  const flower = drawFlower(fp, 220);
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    if (vault) next();
  };
  const title = { create: 'Meet your flower', unlock: 'Welcome back', changed: 'Your new flower' }[mode];
  const text = {
    create: "This flower grows from your passphrase. You'll see it every time you unlock. If it ever looks different, you typed something else, so stop and check.",
    unlock: 'Same flower as always? Then this is your garden.',
    changed: 'A new passphrase grows a new flower. Your seeds and passwords are exactly the same.',
  }[mode];
  const btn = button(mode === 'unlock' ? 'Enter the garden' : 'Continue', go, { kind: 'primary' });
  const screen = h(
    'section',
    { class: `screen reveal reveal-${mode}` },
    h('div', { class: 'flower-stage' }, h('div', { class: 'glow', vars: { h: fp.hue * 15 } }), flower),
    h('h1', { text: title }),
    h('p', { class: 'flower-words', text: capital(describeFlower(fp)) + '.' }),
    h('p', { class: 'muted', text }),
    h('div', { class: 'actions center' }, btn),
  );
  mount(screen, btn);
  replay(flower, 'blooming');
  const timer = mode === 'unlock' ? setTimeout(go, 2600) : undefined;
}

// ---------- unlock ----------

function showUnlock(box: Box, note?: string): void {
  const pass = passphraseInput('Master passphrase', 'current-password');
  const err = errorLine();
  const btn = button('Unlock', () => {}, { kind: 'primary', type: 'submit', icon: 'unlock' });
  const form = h(
    'form',
    { class: 'card unlock', attrs: { novalidate: true, 'aria-label': 'Unlock your garden' } },
    note ? h('p', { class: 'notice', text: note }) : null,
    pass.el,
    err,
    h('div', { class: 'actions' }, btn),
  );
  const art = h('div', { class: 'hero-art' }, drawBud(132));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hide();
    if (!pass.input.value) return err.show('Type your master passphrase.');
    art.classList.add('opening');
    try {
      // Read the stored box again: another tab may have saved since this screen was drawn.
      const latest = (await loadVault()) ?? box;
      const v = await busy(btn, 'Opening the gate…', () => Vault.unlock(latest, pass.input.value));
      pass.input.value = '';
      startSession(v);
      showReveal('unlock', showGarden);
    } catch (ex) {
      art.classList.remove('opening');
      err.show(ex instanceof BoxError ? "That passphrase didn't open this garden." : message(ex));
      pass.input.select();
    }
  });
  const screen = h(
    'section',
    { class: 'screen unlocking' },
    h('div', { class: 'hero' }, art, h('h1', { text: 'Walled Garden' }), h('p', { class: 'lede', text: 'Your garden is locked.' })),
    form,
    h('div', { class: 'below' }, button('Restore from a backup file', () => openRestoreSheet(true), { kind: 'ghost', icon: 'upload' })),
  );
  mount(screen, pass.input);
}

// ---------- restore ----------

function openRestoreSheet(replacing: boolean): void {
  const sh = openSheet('Restore from a backup');
  const file = h('input', { class: 'input', attrs: { type: 'file', accept: '.json,application/json' } });
  const pass = passphraseInput('Master passphrase of that backup', 'current-password');
  const err = errorLine();
  const btn = button('Restore', () => {}, { kind: 'primary', type: 'submit' });
  const form = h(
    'form',
    { attrs: { novalidate: true } },
    h('p', { class: 'muted', text: 'Choose a Walled Garden backup file and type the master passphrase it was saved with.' }),
    replacing ? h('p', { class: 'notice warn', text: 'This replaces the garden stored on this device.' }) : null,
    field('Backup file', file),
    pass.el,
    err,
    h('div', { class: 'actions' }, btn),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hide();
    const f = file.files?.[0];
    if (!f) return err.show('Choose a backup file first.');
    if (f.size > 8 * 1024 * 1024) return err.show("That file is too big to be a Walled Garden backup.");
    let box: Box;
    try {
      box = parseBox(JSON.parse(await f.text()));
    } catch {
      return err.show("That isn't a Walled Garden backup file.");
    }
    try {
      const v = await busy(btn, 'Opening…', () => Vault.unlock(box, pass.input.value));
      if (replacing && (await loadVault()) && !(await confirmAction({ title: 'Replace this garden?', body: 'The garden on this device will be replaced by the backup. Anything not in the backup is lost.', confirm: 'Replace', danger: true }))) {
        v.lock();
        return;
      }
      pass.input.value = '';
      if (vault && !vault.isLocked) vault.lock();
      idle.stop();
      startSession(v);
      await persist();
      sh.close();
      toast('Garden restored.', 'success');
      showReveal('unlock', showGarden);
    } catch (ex) {
      err.show(ex instanceof BoxError ? "That passphrase didn't open this backup." : message(ex));
    }
  });
  sh.body.append(form);
}

// ---------- the garden ----------

interface Current {
  phrase: string;
  chain: string[];
  /** Policy for a phrase that isn't saved yet. Saved sites use their own. */
  policy: Policy;
}

let current: Current | null = null;
let chain: string[] = [];
let els: {
  meadow: HTMLElement;
  chips: HTMLElement;
  result: HTMLElement;
  sites: HTMLElement;
  count: HTMLElement;
  search: HTMLInputElement;
  phrase: HTMLInputElement;
  nag: HTMLElement;
  badge: HTMLElement;
  backupBtn: HTMLButtonElement;
  plants: Map<string, Element>;
} | null = null;

function allSeedMetas(): (SeedMeta & { group?: LockedGroupInfo })[] {
  const v = need();
  return [...v.seeds(), ...v.lockedGroups().flatMap((g) => g.seeds.map((m) => ({ ...m, group: g })))];
}

function chainOptions(): ChainOption[] {
  return allSeedMetas().map((m) => ({ id: m.id, name: m.name, emoji: m.emoji, color: m.color, locked: !!m.group && !m.group.unlocked }));
}

function bloom(ids: string[]): void {
  for (const id of ids) {
    const el = els?.plants.get(id);
    if (el) replay(el, 'blooming');
  }
}

function showGarden(): void {
  const v = need();
  const badge = h('span', { class: 'badge', attrs: { hidden: true } });
  // aria-labels: on phones these buttons show only their icons, so the label carries the name.
  const backupBtn = button('Backup', openBackupSheet, { kind: 'ghost', icon: 'shield', aria: 'Backup' });
  backupBtn.append(badge);
  const topbar = h(
    'header',
    { class: 'topbar' },
    h('div', { class: 'brand' }, drawFlower(v.fingerprint, 34), h('span', { text: 'Walled Garden' })),
    h('nav', { class: 'tools' }, backupBtn, button('Settings', openSettingsSheet, { kind: 'ghost', icon: 'sliders', aria: 'Settings' }), button('Lock', () => lockNow('manual'), { kind: 'ghost', icon: 'lock', aria: 'Lock' })),
  );

  const phrase = h('input', {
    class: 'input input-lg',
    attrs: { type: 'text', placeholder: 'github.com', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'Site or phrase', enterkeyhint: 'go' },
  });
  const chips = h('div', { class: 'chips-host' });
  const result = h('div', { class: 'result-host', attrs: { 'aria-live': 'polite' } });
  const growForm = h(
    'form',
    { class: 'grow-form', attrs: { novalidate: true } },
    h('div', { class: 'grow-row' }, phrase, button('Grow', () => {}, { kind: 'primary', type: 'submit', icon: 'sprout' })),
    chips,
  );
  growForm.addEventListener('submit', (e) => {
    e.preventDefault();
    grow();
  });

  const search = h('input', { class: 'input input-search', attrs: { type: 'search', placeholder: 'Search sites', 'aria-label': 'Search sites' } });
  search.addEventListener('input', renderSites);
  const count = h('span', { class: 'count' });
  const sites = h('ul', { class: 'site-list', attrs: { 'aria-label': 'Saved sites' } });

  const meadow = h('section', { class: 'meadow', attrs: { 'aria-label': 'Your seeds' } });
  const nag = h('div', { class: 'nag', attrs: { hidden: true, role: 'status' } });

  els = { meadow, chips, result, sites, count, search, phrase, nag, badge, backupBtn, plants: new Map() };
  const screen = h(
    'div',
    { class: 'screen garden' },
    topbar,
    h('h1', { class: 'visually-hidden', text: 'Your garden' }),
    nag,
    meadow,
    h(
      'div',
      { class: 'panels' },
      h(
        'section',
        { class: 'card grow', attrs: { 'aria-labelledby': 'grow-title' } },
        h('h2', { text: 'Grow a password', attrs: { id: 'grow-title' } }),
        h('p', { class: 'muted', text: 'Type a site or app. The same seed and phrase always grow the same password.' }),
        growForm,
        result,
      ),
      h(
        'section',
        { class: 'card sites', attrs: { 'aria-labelledby': 'sites-title' } },
        h('div', { class: 'card-head' }, h('h2', { attrs: { id: 'sites-title' } }, 'Your sites ', count)),
        search,
        sites,
      ),
    ),
    h('footer', { class: 'foot' }, `Locks itself after ${plural(settings.autoLockMinutes, 'idle minute')}. Everything stays on this device.`),
  );
  mount(screen);
  refresh();
  if (allSeedMetas().length) phrase.focus();
}

function refresh(): void {
  if (!els || !vault || vault.isLocked) return;
  const valid = new Set(allSeedMetas().map((m) => m.id));
  chain = chain.filter((id) => valid.has(id));
  if (!chain.length) {
    const first = need().seeds()[0];
    if (first) chain = [first.id];
  }
  renderMeadow();
  renderChips();
  renderSites();
  renderNag();
  if (current) renderResult(false);
}

function renderNag(): void {
  if (!els) return;
  const pending = allSeedMetas().filter((m) => !m.backedUpAt);
  els.badge.hidden = pending.length === 0;
  els.backupBtn.setAttribute('aria-label', pending.length ? `Backup, ${plural(pending.length, 'seed')} not backed up` : 'Backup');
  els.badge.textContent = String(pending.length);
  els.nag.hidden = pending.length === 0;
  if (!pending.length) return;
  els.nag.replaceChildren(
    h('span', { class: 'nag-icon', text: '🌧' }),
    h(
      'p',
      {},
      h('strong', { text: `${plural(pending.length, 'seed')} never backed up. ` }),
      `If this device is lost, every password grown from ${pending.length === 1 ? 'it' : 'them'} is lost too.`,
    ),
    button('Back up now', openBackupSheet, { kind: 'primary' }),
  );
}

function plantTile(m: SeedMeta, onClick: () => void): HTMLElement {
  const svg = drawPlant(m);
  els?.plants.set(m.id, svg);
  return h(
    'button',
    {
      class: `plant-tile${m.backedUpAt ? '' : ' needs-backup'}`,
      attrs: { type: 'button', 'data-seed': m.id, 'aria-label': `${m.name}${m.backedUpAt ? '' : ', not backed up'}` },
      vars: { c: safeColor(m.color) },
      on: { click: onClick },
    },
    svg,
    h('span', { class: 'plant-name', text: m.name }),
    m.backedUpAt ? null : h('span', { class: 'dew', attrs: { 'aria-hidden': 'true' } }),
  );
}

function renderMeadow(): void {
  if (!els) return;
  const v = need();
  els.plants.clear();
  const seeds = v.seeds();
  const groups = v.lockedGroups();
  if (!seeds.length && !groups.length) {
    els.meadow.replaceChildren(
      h(
        'div',
        { class: 'empty-garden' },
        h('div', { class: 'hero-art' }, drawBud(96)),
        h('h2', { text: 'Plant your first seed' }),
        h('p', { class: 'muted', text: 'A seed is a random secret key. Passwords grow from a seed plus the name of a site, so a leaked password reveals nothing about the others.' }),
        button('Plant a seed', openPlantSheet, { kind: 'primary', icon: 'plus' }),
      ),
    );
    return;
  }
  const tiles: HTMLElement[] = seeds.map((m) => plantTile(m, () => openSeedSheet(m.id)));
  for (const g of groups) {
    if (g.unlocked) {
      tiles.push(
        h(
          'div',
          { class: 'bed', attrs: { 'data-group': g.id, role: 'group', 'aria-label': `${g.name} (unlocked)` } },
          h('div', { class: 'bed-head' }, h('span', { text: g.name }), button(`Lock ${g.name} again`, () => (need().relockGroup(g.id), refresh()), { kind: 'ghost', icon: 'lock', iconOnly: true })),
          h('div', { class: 'bed-plants' }, ...g.seeds.map((m) => plantTile(m, () => openSeedSheet(m.id)))),
        ),
      );
    } else {
      const lead = g.seeds[0];
      tiles.push(
        h(
          'button',
          {
            class: 'plant-tile bud-tile',
            attrs: { type: 'button', 'data-group': g.id, 'aria-label': `${g.name}, locked, ${plural(g.seeds.length, 'seed')}` },
            on: { click: () => openUnlockGroupSheet(g.id) },
          },
          drawPlant({ id: g.id, color: lead?.color ?? '#8b6cf0', emoji: '🔒' }, 'bud'),
          h('span', { class: 'plant-name' }, icon('lock', 13), ` ${g.name}`),
          h('span', { class: 'plant-sub', text: plural(g.seeds.length, 'seed') }),
        ),
      );
    }
  }
  tiles.push(
    h(
      'button',
      { class: 'plant-tile add-tile', attrs: { type: 'button', 'aria-label': 'Plant a seed' }, on: { click: openPlantSheet } },
      h('span', { class: 'add-circle' }, icon('plus', 26)),
      h('span', { class: 'plant-name', text: 'Plant a seed' }),
    ),
  );
  els.meadow.replaceChildren(...tiles);
}

function renderChips(): void {
  if (!els) return;
  const opts = chainOptions();
  els.chips.replaceChildren(
    opts.length
      ? chainPicker(opts, chain, (c) => {
          chain = c;
          if (current) {
            current = { ...current, chain: [...c] };
            renderResult(true);
          }
        })
      : h('p', { class: 'muted small', text: 'Plant a seed first.' }),
  );
}

function findSite(phrase: string, c: string[]): Site | undefined {
  return need()
    .sites()
    .find((s) => s.phrase === phrase && s.chain.join() === c.join());
}

/** Derive, or open the "unlock this bed" sheet and return null when a seed is locked. */
function deriveOrAsk(fn: () => string, retry?: () => void): string | null {
  try {
    return fn();
  } catch (e) {
    if (e instanceof LockedError) {
      openUnlockGroupSheet(e.groupId, retry);
      return null;
    }
    throw e;
  }
}

function grow(): void {
  if (!els) return;
  let phrase: string;
  try {
    phrase = normalizePhrase(els.phrase.value);
  } catch (e) {
    toast(message(e), 'error');
    return;
  }
  if (!phrase) {
    els.phrase.focus();
    return;
  }
  if (!chain.length) {
    toast('Plant a seed first.', 'error');
    return;
  }
  current = { phrase, chain: [...chain], policy: { ...DEFAULT_POLICY } };
  renderResult(true);
}

function renderResult(doBloom: boolean): void {
  if (!els || !current) return;
  const v = need();
  const cur = current;
  const site = findSite(cur.phrase, cur.chain);
  const policy = site ? site.policy : cur.policy;
  const derive = () => (site ? v.password(site.id) : v.derive({ phrase: cur.phrase, chain: cur.chain, policy: cur.policy }));
  let pw: string;
  try {
    pw = derive();
  } catch (e) {
    if (e instanceof LockedError) {
      const g = v.lockedGroups().find((x) => x.id === e.groupId);
      els.result.replaceChildren(
        h(
          'div',
          { class: 'result locked-result' },
          h('p', {}, icon('lock', 16), ` This password grows from a seed in “${g?.name ?? 'a locked bed'}”.`),
          button('Unlock it', () => openUnlockGroupSheet(e.groupId, () => renderResult(true)), { kind: 'primary', icon: 'unlock' }),
        ),
      );
      return;
    }
    els.result.replaceChildren(h('p', { class: 'error', text: message(e) }));
    return;
  }

  const slot = h('div', { class: 'secret-slot' });
  const actions = h('div', { class: 'result-actions' });
  const meta = h('p', { class: 'result-meta' });
  const setSecret = (secret: string, p: Policy) => {
    const sv = secretView(secret);
    slot.replaceChildren(sv.el);
    actions.replaceChildren(
      sv.toggle,
      copyButton(
        async () => {
          const s = deriveOrAsk(derive);
          if (s !== null && !findSite(cur.phrase, cur.chain)) saveCurrent(true);
          return s;
        },
        () => {
          bloom(cur.chain);
          toast('Copied. The clipboard clears itself in 20 seconds.', 'success');
        },
      ),
    );
    meta.textContent = `${site ? (site.counter > 1 ? `Saved · version ${site.counter}` : 'Saved') : 'Not saved yet'} · ${policySummary(p)} · ≈ ${Math.floor(entropyBits(p))} bits`;
  };
  setSecret(pw, policy);

  const card = h(
    'div',
    { class: 'result', attrs: { 'data-phrase': cur.phrase } },
    h(
      'div',
      { class: 'result-head' },
      h('span', { class: 'result-phrase', text: cur.phrase }),
      h('span', { class: `pill ${site ? 'pill-saved' : 'pill-new'}`, text: site ? 'Saved' : 'New' }),
    ),
    h('div', { class: 'secret-row' }, slot, actions),
    meta,
  );

  if (site) {
    card.append(h('div', { class: 'actions start' }, button('Edit site', () => openSiteSheet(site.id), { kind: 'secondary', icon: 'edit' })));
  } else {
    const editor = policyEditor(cur.policy, (p) => {
      if (!p) return;
      cur.policy = p;
      const s = deriveOrAsk(() => v.derive({ phrase: cur.phrase, chain: cur.chain, policy: p }));
      if (s !== null) setSecret(s, p);
    });
    card.append(
      h('details', { class: 'policy-details' }, h('summary', { text: 'Password rules' }), editor),
      h('div', { class: 'actions start' }, button('Save site', () => saveCurrent(false), { kind: 'secondary', icon: 'check' })),
    );
  }
  els.result.replaceChildren(card);
  if (doBloom) bloom(cur.chain);
}

function saveCurrent(quiet: boolean): void {
  if (!current) return;
  try {
    need().addSite({ phrase: current.phrase, chain: current.chain, policy: current.policy });
    void persist();
    if (!quiet) toast(`Saved ${current.phrase}.`, 'success');
    refresh();
  } catch (e) {
    toast(message(e), 'error');
  }
}

function renderSites(): void {
  if (!els) return;
  const v = need();
  const all = v.sites();
  const q = els.search.value.trim().toLowerCase();
  const list = all.filter((s) => s.phrase.includes(q) || (s.note ?? '').toLowerCase().includes(q)).sort((a, b) => a.phrase.localeCompare(b.phrase));
  els.count.textContent = String(all.length);
  els.search.hidden = all.length < 6;
  const metas = new Map(allSeedMetas().map((m) => [m.id, m]));
  if (!list.length) {
    els.sites.replaceChildren(
      h('li', { class: 'empty', text: all.length ? 'No sites match.' : 'No saved sites yet. Grow a password and copy it, and the site is remembered here.' }),
    );
    return;
  }
  els.sites.replaceChildren(
    ...list.map((s) => {
      const seeds = s.chain.map((id) => metas.get(id));
      const lead = seeds[0];
      const open = () => {
        if (!els) return;
        els.phrase.value = s.phrase;
        chain = [...s.chain];
        current = { phrase: s.phrase, chain: [...s.chain], policy: { ...s.policy } };
        renderChips();
        renderResult(true);
        els.result.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };
      return h(
        'li',
        { class: 'site', attrs: { 'data-site': s.id } },
        h(
          'button',
          { class: 'site-main', attrs: { type: 'button', 'aria-label': `Open ${s.phrase}` }, on: { click: open } },
          h('span', { class: 'avatar', text: s.phrase.charAt(0).toUpperCase(), vars: { c: safeColor(lead?.color ?? '#4f9d69') } }),
          h(
            'span',
            { class: 'site-text' },
            h('span', { class: 'site-phrase', text: s.phrase }),
            h(
              'span',
              { class: 'site-meta' },
              seeds.map((m) => (m ? `${m.emoji} ${m.name}` : '?')).join(' + '),
              ` · ${policySummary(s.policy)}`,
              s.counter > 1 ? ` · v${s.counter}` : '',
              s.note ? ` · ${s.note}` : '',
            ),
          ),
        ),
        h(
          'span',
          { class: 'site-actions' },
          copyButton(
            async () => deriveOrAsk(() => need().password(s.id), refresh),
            () => {
              bloom(s.chain);
              toast(`Copied ${s.phrase}. The clipboard clears itself in 20 seconds.`, 'success');
            },
          ),
          button(`Edit ${s.phrase}`, () => openSiteSheet(s.id), { kind: 'ghost', icon: 'edit', iconOnly: true }),
        ),
      );
    }),
  );
}

// ---------- seed look editor (shared by plant and seed sheets) ----------

interface Look {
  name: string;
  emoji: string;
  color: string;
  image?: string;
}

function lookEditor(initial: Look, onChange: (l: Look) => void): { el: HTMLElement; value: () => Look } {
  const look: Look = { ...initial };
  const preview = h('div', { class: 'seed-preview' });
  const name = h('input', { class: 'input', attrs: { type: 'text', maxlength: 60, autocomplete: 'off', 'aria-label': 'Seed name' } });
  name.value = look.name;
  const emojis = h('div', { class: 'emoji-grid', attrs: { role: 'group', 'aria-label': 'Emoji' } });
  const colors = h('div', { class: 'swatches', attrs: { role: 'group', 'aria-label': 'Color' } });
  const custom = h('input', { class: 'swatch-custom', attrs: { type: 'color', 'aria-label': 'Custom color' } });
  const imgInput = h('input', { class: 'visually-hidden', attrs: { type: 'file', accept: 'image/*', 'aria-label': 'Choose image' } });
  const imgRow = h('div', { class: 'image-row' });

  const update = () => {
    preview.replaceChildren(drawPlant({ id: 'preview', color: look.color, emoji: look.emoji, ...(look.image ? { image: look.image } : {}) }));
    emojis.replaceChildren(
      ...[...new Set([look.emoji, ...EMOJI])].map((e) =>
        h('button', {
          class: 'emoji-btn',
          text: e,
          attrs: { type: 'button', 'aria-pressed': String(e === look.emoji), 'aria-label': e },
          on: {
            click: () => {
              look.emoji = e;
              update();
            },
          },
        }),
      ),
    );
    colors.replaceChildren(
      ...PALETTE.map((c) =>
        h('button', {
          class: 'swatch',
          vars: { c },
          attrs: { type: 'button', 'aria-pressed': String(c.toLowerCase() === look.color.toLowerCase()), 'aria-label': `Color ${c}` },
          on: {
            click: () => {
              look.color = c;
              update();
            },
          },
        }),
      ),
      custom,
    );
    custom.value = safeColor(look.color);
    imgRow.replaceChildren(
      ...[
        button(look.image ? 'Change image' : 'Add an image', () => imgInput.click(), { kind: 'ghost', icon: 'image' }),
        look.image
        ? button(
            'Remove image',
            () => {
              delete look.image;
              update();
            },
            { kind: 'ghost', icon: 'x' },
          )
        : null,
      ].filter((x): x is HTMLButtonElement => x !== null),
    );
    onChange({ ...look });
  };
  name.addEventListener('input', () => {
    look.name = name.value;
    onChange({ ...look });
  });
  custom.addEventListener('input', () => {
    look.color = custom.value;
    update();
  });
  imgInput.addEventListener('change', async () => {
    const f = imgInput.files?.[0];
    imgInput.value = '';
    if (!f) return;
    try {
      look.image = await shrinkImage(f);
      update();
    } catch (e) {
      toast(message(e), 'error');
    }
  });
  const reroll = button(
    'Random name',
    () => {
      const r = randomSeedLook();
      look.name = name.value = r.name;
      look.emoji = r.emoji;
      look.color = r.color;
      update();
    },
    { kind: 'ghost', icon: 'dice', iconOnly: true },
  );
  update();
  const el = h(
    'div',
    { class: 'look-editor' },
    preview,
    h('div', { class: 'look-fields' }, h('div', { class: 'field' }, h('label', { text: 'Name', attrs: { for: (name.id = nextId('seed-name')) } }), h('div', { class: 'input-wrap' }, name, reroll)), h('div', { class: 'field' }, h('span', { class: 'label', text: 'Emoji' }), emojis), h('div', { class: 'field' }, h('span', { class: 'label', text: 'Color' }), colors), imgRow, imgInput),
  );
  return { el, value: () => ({ ...look, name: name.value.trim() || look.name }) };
}

/** Crop and shrink an image to a small square data: URL that fits the vault's 96 KB limit. */
async function shrinkImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('choose an image file');
  const bmp = await createImageBitmap(file);
  for (const [size, type, q] of [
    [160, 'image/webp', 0.82],
    [128, 'image/jpeg', 0.75],
    [96, 'image/jpeg', 0.6],
  ] as const) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    const side = Math.min(bmp.width, bmp.height);
    ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
    const url = c.toDataURL(type, q);
    if (url.startsWith('data:image/') && url.length <= MAX_IMAGE_CHARS) return url;
  }
  throw new Error('that image is too detailed to store; try a simpler one');
}

// ---------- plant a seed ----------

function openPlantSheet(): void {
  const sh = openSheet('Plant a seed', { className: 'sheet-seed' });
  let look: Look = randomSeedLook();
  const editor = lookEditor(look, (l) => (look = l));
  const err = errorLine();

  const words = h('textarea', { class: 'input mono words-input', attrs: { rows: 5, spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-label': 'Your 24 words', placeholder: 'abandon ability able …' } });

  const tabNew = h('button', { class: 'tab', text: 'New seed', attrs: { type: 'button', role: 'tab', 'aria-selected': 'true' } });
  const tabRestore = h('button', { class: 'tab', text: 'From 24 words', attrs: { type: 'button', role: 'tab', 'aria-selected': 'false' } });
  const restorePane = h(
    'div',
    { class: 'restore-pane', attrs: { hidden: true } },
    h('p', { class: 'muted', text: 'Bring back a seed from its 24-word paper backup. The same seed grows the same passwords as before.' }),
    words,
  );
  const plantBtn = button('Plant seed', () => {}, { kind: 'primary', type: 'submit', icon: 'sprout' });
  const select = (restore: boolean) => {
    tabNew.setAttribute('aria-selected', String(!restore));
    tabRestore.setAttribute('aria-selected', String(restore));
    restorePane.hidden = !restore;
    plantBtn.querySelector('span')!.textContent = restore ? 'Restore seed' : 'Plant seed';
    if (restore) words.focus();
  };
  tabNew.addEventListener('click', () => select(false));
  tabRestore.addEventListener('click', () => select(true));

  const form = h('form', { attrs: { novalidate: true } }, h('div', { class: 'tabs', attrs: { role: 'tablist' } }, tabNew, tabRestore), restorePane, editor.el, err, h('div', { class: 'actions' }, plantBtn));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    err.hide();
    const v = need();
    const l = editor.value();
    const input = { name: l.name, emoji: l.emoji, color: safeColor(l.color), ...(l.image ? { image: l.image } : {}) };
    try {
      const restoring = !restorePane.hidden;
      const meta = restoring ? v.importSeed(words.value, input) : v.addSeed(input);
      if (restoring) v.markBackedUp(meta.id);
      words.value = '';
      void persist();
      sh.close();
      if (!chain.length || !allSeedMetas().some((m) => chain.includes(m.id))) chain = [meta.id];
      refresh();
      const tile = els?.meadow.querySelector(`[data-seed="${meta.id}"]`);
      if (tile) replay(tile, 'sprouting');
      toast(restoring ? `${meta.name} is back.` : `${meta.name} planted. Back it up next: its 24 words or a backup file.`, 'success');
    } catch (ex) {
      err.show(message(ex));
    }
  });
  sh.body.append(form);
}

// ---------- one seed ----------

function openSeedSheet(id: string): void {
  const meta = allSeedMetas().find((m) => m.id === id);
  if (!meta) return;
  const group = meta.group;
  const sh = openSheet(meta.name, { className: 'sheet-seed' });
  let look: Look = { name: meta.name, emoji: meta.emoji, color: meta.color, ...(meta.image ? { image: meta.image } : {}) };
  const editor = lookEditor(look, (l) => (look = l));
  const err = errorLine();

  const save = button(
    'Save changes',
    async () => {
      err.hide();
      try {
        const v = need();
        const l = editor.value();
        v.updateSeed(id, { name: l.name, emoji: l.emoji, color: safeColor(l.color), image: l.image ?? null });
        if (group) await v.resealGroup(group.id);
        await persist();
        sh.close();
        refresh();
      } catch (ex) {
        err.show(message(ex));
      }
    },
    { kind: 'primary', icon: 'check' },
  );

  const status = h('p', { class: 'backup-status' });
  const setStatus = (at?: number) => {
    status.className = `backup-status ${at ? 'ok' : 'warn'}`;
    status.textContent = at ? `Backed up ${new Date(at).toLocaleDateString(undefined, { dateStyle: 'medium' })}.` : 'Never backed up.';
  };
  setStatus(meta.backedUpAt);
  const wordsHost = h('div', { class: 'words-host' });
  const showWords = button(
    'Show the 24 words',
    () => {
      const words = need().mnemonic(id);
      const done = button(
        'I wrote them down',
        async () => {
          const v = need();
          v.markBackedUp(id);
          if (group) await v.resealGroup(group.id);
          await persist();
          setStatus(Date.now());
          wordsHost.replaceChildren();
          showWords.hidden = false;
          refresh();
          toast('Marked as backed up.', 'success');
        },
        { kind: 'primary', icon: 'check' },
      );
      wordsHost.replaceChildren(
        h('p', { class: 'notice warn', text: "Anyone who sees these words has this seed. Write them on paper, in order. Don't take a screenshot." }),
        h('ol', { class: 'words', attrs: { 'aria-label': '24-word backup' } }, ...words.map((w) => h('li', {}, h('span', { class: 'w', text: w })))),
        h('div', { class: 'actions' }, button('Hide', () => (wordsHost.replaceChildren(), (showWords.hidden = false)), { kind: 'secondary' }), done),
      );
      showWords.hidden = true;
    },
    { kind: 'secondary', icon: 'words' },
  );

  const danger = group
    ? h('p', { class: 'muted small', text: `This seed lives in the locked bed “${group.name}”.` })
    : h(
        'div',
        { class: 'actions start wrap' },
        button('Lock behind a second passphrase', () => (sh.close(), openLockSheet([id])), { kind: 'ghost', icon: 'lock' }),
        button(
          'Remove seed',
          async () => {
            const ok = await confirmAction({
              title: `Remove ${meta.name}?`,
              body: 'Passwords grown from this seed can only come back from its 24 words or a backup file.',
              confirm: 'Remove',
              danger: true,
            });
            if (!ok) return;
            try {
              need().removeSeed(id);
              await persist();
              sh.close();
              refresh();
            } catch (ex) {
              err.show(message(ex));
            }
          },
          { kind: 'danger', icon: 'trash' },
        ),
      );

  sh.body.append(
    editor.el,
    err,
    h('div', { class: 'actions' }, save),
    h('section', { class: 'sub' }, h('h3', { text: 'Paper backup' }), status, h('p', { class: 'muted', text: "24 words bring this seed back on any device, even without your passphrase. Your site list isn't in the words, so keep a backup file too." }), showWords, wordsHost),
    h('section', { class: 'sub' }, h('h3', { text: 'More' }), danger),
  );
}

// ---------- sites ----------

function openSiteSheet(siteId: string): void {
  const site = need()
    .sites()
    .find((s) => s.id === siteId);
  if (!site) return;
  const sh = openSheet(site.phrase);
  let c = [...site.chain];
  let policy: Policy | null = { ...site.policy };
  const counter = h('input', { class: 'input input-num', attrs: { type: 'number', min: 1, step: 1, 'aria-label': 'Version' } });
  counter.value = String(site.counter);
  const note = h('textarea', { class: 'input', attrs: { rows: 2, maxlength: 500, 'aria-label': 'Note', placeholder: 'Username, recovery hints… (not secrets)' } });
  note.value = site.note ?? '';
  const err = errorLine();

  const rotate = button(
    'New password',
    () => {
      counter.value = String(Number(counter.value || site.counter) + 1);
      toast('Save to switch to the new password, then change it on the site too.');
    },
    { kind: 'ghost', icon: 'rotate' },
  );

  const save = button(
    'Save changes',
    async () => {
      err.hide();
      if (!policy) return err.show('Fix the password rules first.');
      const n = Number(counter.value);
      if (!Number.isInteger(n) || n < 1) return err.show('The version must be a whole number, 1 or more.');
      const changes = c.join() !== site.chain.join() || n !== site.counter || !samePolicy(policy, site.policy);
      if (
        changes &&
        !(await confirmAction({
          title: 'Change this password?',
          body: `This grows a different password for ${site.phrase}. Update it on the site too, or you won't be able to sign in.`,
          confirm: 'Change it',
        }))
      )
        return;
      try {
        need().updateSite(siteId, { chain: c, counter: n, policy, note: note.value.trim() });
        await persist();
        sh.close();
        refresh();
        toast('Saved.', 'success');
      } catch (ex) {
        err.show(message(ex));
      }
    },
    { kind: 'primary', icon: 'check' },
  );

  const del = button(
    'Delete site',
    async () => {
      const ok = await confirmAction({
        title: `Delete ${site.phrase}?`,
        body: 'The password itself still grows from the same seed and phrase, but its version and rules are forgotten.',
        confirm: 'Delete',
        danger: true,
      });
      if (!ok) return;
      need().removeSite(siteId);
      if (current?.phrase === site.phrase) current = null;
      els?.result.replaceChildren();
      await persist();
      sh.close();
      refresh();
    },
    { kind: 'danger', icon: 'trash' },
  );

  sh.body.append(
    h('div', { class: 'field' }, h('span', { class: 'label', text: 'Seeds' }), chainPicker(chainOptions(), c, (x) => (c = x))),
    h('div', { class: 'field' }, h('span', { class: 'label', text: 'Password rules' }), policyEditor(site.policy, (p) => (policy = p))),
    h('div', { class: 'field' }, h('label', { text: 'Version', attrs: { for: (counter.id = nextId('site-counter')) } }), h('div', { class: 'input-wrap start' }, counter, rotate), h('p', { class: 'hint', text: 'Bump the version when a site makes you change your password. Old versions still work if you set the number back.' })),
    field('Note', note),
    err,
    h('div', { class: 'actions split' }, del, save),
  );
}

// ---------- locked beds ----------

function openLockSheet(preselect: string[]): void {
  const v = need();
  const sh = openSheet('Lock seeds in a bed');
  const seeds = v.seeds();
  const checks = seeds.map((m) => {
    const cb = h('input', { attrs: { type: 'checkbox', value: m.id } });
    cb.checked = preselect.includes(m.id);
    return { m, cb };
  });
  const name = h('input', { class: 'input', attrs: { type: 'text', maxlength: 40 } });
  name.value = 'Hidden bed';
  const pass = passphraseInput('Passphrase for this bed', 'new-password');
  const again = passphraseInput('Type it again', 'new-password');
  const err = errorLine();
  const btn = button('Lock seeds', () => {}, { kind: 'primary', type: 'submit', icon: 'lock' });
  const form = h(
    'form',
    { attrs: { novalidate: true } },
    h('p', { class: 'muted', text: "These seeds move behind their own passphrase. Your master passphrase alone can't grow their passwords any more. If you forget this passphrase, only the seeds' 24 words bring them back." }),
    h('div', { class: 'field' }, h('span', { class: 'label', text: 'Seeds' }), h('div', { class: 'check-list' }, ...checks.map(({ m, cb }) => h('label', { class: 'check' }, cb, h('span', { text: `${m.emoji} ${m.name}` }), m.backedUpAt ? null : h('span', { class: 'pill pill-new', text: 'not backed up' }))))),
    field('Name of the bed', name),
    pass.el,
    strengthMeter(pass.input),
    again.el,
    err,
    h('div', { class: 'actions' }, btn),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hide();
    const ids = checks.filter((x) => x.cb.checked).map((x) => x.m.id);
    if (!ids.length) return err.show('Choose at least one seed.');
    const p = pass.input.value;
    if ([...p.normalize('NFKC')].length < MIN_PASSPHRASE_CHARS) return err.show(`Use at least ${MIN_PASSPHRASE_CHARS} characters.`);
    if (estimate(p).score < MIN_SCORE) return err.show('That passphrase is too easy to guess.');
    if (p !== again.input.value) return err.show("The two passphrases don't match.");
    try {
      const g = await busy(btn, 'Locking…', () => need().lockSeeds(name.value.trim() || 'Hidden bed', ids, p));
      pass.input.value = again.input.value = '';
      await persist();
      sh.close();
      refresh();
      toast(`${plural(g.seeds.length, 'seed')} locked in “${g.name}”.`, 'success');
    } catch (ex) {
      err.show(message(ex));
    }
  });
  sh.body.append(form);
}

function openUnlockGroupSheet(groupId: string, after?: () => void): void {
  const g = need()
    .lockedGroups()
    .find((x) => x.id === groupId);
  if (!g) return;
  const sh = openSheet(`Unlock “${g.name}”`, { className: 'sheet-small' });
  const pass = passphraseInput('Passphrase for this bed', 'current-password');
  const err = errorLine();
  const btn = button('Unlock', () => {}, { kind: 'primary', type: 'submit', icon: 'unlock' });
  const form = h('form', { attrs: { novalidate: true } }, h('p', { class: 'muted', text: `${plural(g.seeds.length, 'seed')}: ${g.seeds.map((m) => `${m.emoji} ${m.name}`).join(', ')}. It locks again with the garden.` }), pass.el, err, h('div', { class: 'actions' }, btn));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hide();
    try {
      await busy(btn, 'Opening…', () => need().unlockGroup(groupId, pass.input.value));
      pass.input.value = '';
      sh.close();
      refresh();
      bloom(g.seeds.map((m) => m.id));
      after?.();
    } catch (ex) {
      err.show(ex instanceof BoxError ? "That passphrase didn't open this bed." : message(ex));
      pass.input.select();
    }
  });
  sh.body.append(form);
  pass.input.focus();
}

// ---------- backup ----------

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = h('a', { attrs: { href: url, download: name } });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function openBackupSheet(): void {
  const sh = openSheet('Back up your garden');
  const render = () => {
    const v = need();
    const metas = allSeedMetas();
    const fileBtn = button(
      'Download backup file',
      async () => {
        const text = await v.exportBackup();
        const day = new Date().toISOString().slice(0, 10);
        download(`walled-garden-${day}.json`, text);
        await persist();
        refresh();
        render();
        toast('Backup saved. Keep a copy somewhere other than this device.', 'success');
      },
      { kind: 'primary', icon: 'download' },
    );
    const locked = v.lockedGroups().filter((g) => !g.unlocked);
    sh.body.replaceChildren(
      h(
        'section',
        { class: 'sub first' },
        h('h3', { text: 'Backup file' }),
        h('p', { class: 'muted', text: 'One encrypted file with every seed and site, locked with your master passphrase. Locked beds stay sealed inside it under their own passphrases.' }),
        fileBtn,
      ),
      h(
        'section',
        { class: 'sub' },
        h('h3', { text: 'Paper backup, seed by seed' }),
        h('p', { class: 'muted', text: '24 words per seed. They work without any passphrase, so keep the paper safe.' }),
        metas.length
          ? h(
              'ul',
              { class: 'backup-list' },
              ...metas
                .filter((m) => !m.group || m.group.unlocked)
                .map((m) =>
                  h(
                    'li',
                    {},
                    h('span', { class: 'bl-name', text: `${m.emoji} ${m.name}` }),
                    h('span', { class: `pill ${m.backedUpAt ? 'pill-saved' : 'pill-new'}`, text: m.backedUpAt ? 'backed up' : 'not yet' }),
                    button('Words', () => (sh.close(), openSeedSheet(m.id)), { kind: 'ghost', icon: 'words' }),
                  ),
                ),
            )
          : h('p', { class: 'muted small', text: 'No seeds yet.' }),
        locked.length ? h('p', { class: 'muted small', text: `Unlock ${locked.map((g) => `“${g.name}”`).join(', ')} to see the words for its seeds.` }) : null,
      ),
    );
  };
  render();
}

// ---------- settings ----------

function openSettingsSheet(): void {
  const sh = openSheet('Settings');
  const select = h('select', { class: 'input' }, ...AUTO_LOCK_CHOICES.map((m) => h('option', { text: plural(m, 'minute'), attrs: { value: m } })));
  select.value = String(settings.autoLockMinutes);
  select.addEventListener('change', async () => {
    settings = { ...settings, autoLockMinutes: Number(select.value) };
    idle.minutes = settings.autoLockMinutes;
    await saveSettings(settings);
    const foot = document.querySelector('.foot');
    if (foot) foot.textContent = `Locks itself after ${plural(settings.autoLockMinutes, 'idle minute')}. Everything stays on this device.`;
  });

  // change passphrase
  const cur = passphraseInput('Current passphrase', 'current-password');
  const next = passphraseInput('New passphrase', 'new-password');
  const again = passphraseInput('Type the new one again', 'new-password');
  const err = errorLine();
  const changeBtn = button('Change passphrase', () => {}, { kind: 'primary', type: 'submit' });
  const changeForm = h('form', { attrs: { novalidate: true } }, cur.el, next.el, strengthMeter(next.input), again.el, err, h('div', { class: 'actions' }, changeBtn));
  changeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hide();
    const p = next.input.value;
    if ([...p.normalize('NFKC')].length < MIN_PASSPHRASE_CHARS) return err.show(`Use at least ${MIN_PASSPHRASE_CHARS} characters.`);
    if (estimate(p).score < MIN_SCORE) return err.show('That passphrase is too easy to guess.');
    if (p !== again.input.value) return err.show("The new passphrases don't match.");
    try {
      await busy(changeBtn, 'Checking…', async () => {
        const v = need();
        try {
          (await Vault.unlock(await v.seal(), cur.input.value)).lock();
        } catch {
          throw new Error("the current passphrase isn't right");
        }
        await v.changePassphrase(p);
      });
      cur.input.value = next.input.value = again.input.value = '';
      await persist();
      sh.close();
      showReveal('changed', showGarden);
    } catch (ex) {
      err.show(message(ex));
    }
  });

  // erase
  const confirmWord = h('input', { class: 'input', attrs: { type: 'text', autocomplete: 'off', 'aria-label': 'Type erase to confirm', placeholder: 'erase' } });
  const eraseBtn = button(
    'Erase this garden',
    async () => {
      if (confirmWord.value.trim().toLowerCase() !== 'erase') {
        toast('Type “erase” first.', 'error');
        return;
      }
      // Drop the session first, so no save can run after the delete and bring the garden back.
      idle.stop();
      const v = vault;
      vault = null;
      dirty = false;
      if (v && !v.isLocked) {
        v.relockAll();
        v.lock();
      }
      await saving;
      await eraseVault();
      channel?.postMessage('saved');
      sh.close();
      current = null;
      clearIfRecent();
      showWelcome();
      toast('This device no longer holds a garden.');
    },
    { kind: 'danger', icon: 'trash' },
  );

  sh.body.append(
    h('section', { class: 'sub first' }, h('h3', { text: 'Auto-lock' }), field('Lock after this long without activity', select)),
    h('details', { class: 'sub' }, h('summary', {}, h('h3', { text: 'Change master passphrase' })), h('p', { class: 'muted', text: 'Only the vault is re-encrypted. Every password stays exactly the same.' }), changeForm),
    h('section', { class: 'sub' }, h('h3', { text: 'Restore' }), h('p', { class: 'muted', text: 'Replace this garden with one from a backup file.' }), button('Restore from a backup file', () => (sh.close(), openRestoreSheet(true)), { kind: 'secondary', icon: 'upload' })),
    h('details', { class: 'sub danger-zone' }, h('summary', {}, h('h3', { text: 'Erase from this device' })), h('p', { class: 'muted', text: "Deletes the encrypted garden from this browser. Without a backup file or your seeds' 24 words, your passwords are gone for good." }), h('div', { class: 'input-wrap' }, confirmWord, eraseBtn)),
    h('section', { class: 'sub' }, h('h3', { text: 'About' }), h('p', { class: 'muted small', text: 'Walled Garden · derivation v1 · vault format v1. Runs entirely in this browser: no server, no network requests, no analytics.' })),
  );
}
