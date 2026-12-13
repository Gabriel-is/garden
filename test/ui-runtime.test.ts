// Runtime behaviour of the idle lock and the clipboard auto-clear, with fake timers and stubbed
// browser globals (the E2E suite covers them in a real browser too).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();
const fire = (type: string) => listeners.get(type)?.forEach((fn) => fn());

beforeEach(() => {
  listeners.clear();
  vi.useFakeTimers();
  const add = (type: string, fn: Listener) => (listeners.get(type) ?? listeners.set(type, new Set()).get(type)!).add(fn);
  const remove = (type: string, fn: Listener) => listeners.get(type)?.delete(fn);
  vi.stubGlobal('addEventListener', add);
  vi.stubGlobal('removeEventListener', remove);
  vi.stubGlobal('document', { addEventListener: add, removeEventListener: remove });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('IdleLock', () => {
  it('locks after the idle period, and activity postpones it', async () => {
    const { IdleLock } = await import('../src/ui/idle');
    const onIdle = vi.fn();
    const idle = new IdleLock(1, onIdle);
    idle.start();
    vi.advanceTimersByTime(50_000);
    fire('pointermove');
    vi.advanceTimersByTime(50_000);
    expect(onIdle).not.toHaveBeenCalled();
    vi.advanceTimersByTime(11_000);
    expect(onIdle).toHaveBeenCalledTimes(1);
    // It stops itself after firing, and removes its listeners.
    vi.advanceTimersByTime(120_000);
    expect(onIdle).toHaveBeenCalledTimes(1);
    expect([...listeners.values()].every((s) => s.size === 0)).toBe(true);
  });

  it('honours a changed timeout and stop()', async () => {
    const { IdleLock } = await import('../src/ui/idle');
    const onIdle = vi.fn();
    const idle = new IdleLock(5, onIdle);
    idle.minutes = 2;
    idle.start();
    vi.advanceTimersByTime(121_000);
    expect(onIdle).toHaveBeenCalledTimes(1);
    idle.start();
    idle.stop();
    vi.advanceTimersByTime(600_000);
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('locks at once when the tab comes back after the timeout (sleeping laptop)', async () => {
    const { IdleLock } = await import('../src/ui/idle');
    const onIdle = vi.fn();
    new IdleLock(1, onIdle).start();
    vi.setSystemTime(Date.now() + 10 * 60_000); // wall clock jumps; no interval ticks ran
    fire('visibilitychange');
    expect(onIdle).toHaveBeenCalledTimes(1);
  });
});

describe('clipboard auto-clear', () => {
  function stubClipboard(fail = false) {
    const writes: string[] = [];
    let failing = fail;
    const writeText = vi.fn(async (t: string) => {
      if (failing && t === '') throw new Error('Document is not focused');
      writes.push(t);
    });
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    return { writes, setFailing: (f: boolean) => (failing = f) };
  }

  it('clears 20 seconds after a copy', async () => {
    const cb = stubClipboard();
    const { copySecret, CLEAR_AFTER_MS } = await import('../src/ui/clipboard');
    await copySecret('hunter2-but-longer');
    await vi.advanceTimersByTimeAsync(CLEAR_AFTER_MS - 1);
    expect(cb.writes).toEqual(['hunter2-but-longer']);
    await vi.advanceTimersByTimeAsync(1);
    expect(cb.writes).toEqual(['hunter2-but-longer', '']);
  });

  it('locking clears a copy inside its window, but leaves the clipboard alone afterwards', async () => {
    const cb = stubClipboard();
    const { copySecret, clearIfRecent, CLEAR_AFTER_MS } = await import('../src/ui/clipboard');
    await copySecret('secret-one');
    clearIfRecent();
    await vi.advanceTimersByTimeAsync(0);
    expect(cb.writes).toEqual(['secret-one', '']);
    await vi.advanceTimersByTimeAsync(CLEAR_AFTER_MS * 2);
    expect(cb.writes).toEqual(['secret-one', '']);

    await copySecret('secret-two');
    await vi.advanceTimersByTimeAsync(CLEAR_AFTER_MS);
    cb.writes.length = 0;
    // The user copies something else later; a lock must not wipe it.
    clearIfRecent();
    await vi.advanceTimersByTimeAsync(0);
    expect(cb.writes).toEqual([]);
  });

  it('retries the clear when the page regains focus', async () => {
    const cb = stubClipboard(true);
    const { copySecret, CLEAR_AFTER_MS } = await import('../src/ui/clipboard');
    await copySecret('secret');
    await vi.advanceTimersByTimeAsync(CLEAR_AFTER_MS);
    expect(cb.writes).toEqual(['secret']);
    cb.setFailing(false);
    fire('focus');
    await vi.advanceTimersByTimeAsync(0);
    expect(cb.writes).toEqual(['secret', '']);
  });
});
