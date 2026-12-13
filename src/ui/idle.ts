/** Idle auto-lock. Any pointer, key, wheel or touch activity resets the timer. */
const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

export class IdleLock {
  #ms: number;
  #last = Date.now();
  #timer: ReturnType<typeof setInterval> | undefined;
  #onIdle: () => void;
  #bump = () => {
    this.#last = Date.now();
  };
  #check = () => {
    if (Date.now() - this.#last >= this.#ms) {
      this.stop();
      this.#onIdle();
    }
  };

  constructor(minutes: number, onIdle: () => void) {
    this.#ms = minutes * 60_000;
    this.#onIdle = onIdle;
  }

  set minutes(m: number) {
    this.#ms = m * 60_000;
  }

  start(): void {
    this.stop();
    this.#last = Date.now();
    for (const e of EVENTS) addEventListener(e, this.#bump, { passive: true, capture: true });
    document.addEventListener('visibilitychange', this.#check);
    this.#timer = setInterval(this.#check, 1000);
  }

  stop(): void {
    for (const e of EVENTS) removeEventListener(e, this.#bump, { capture: true });
    document.removeEventListener('visibilitychange', this.#check);
    clearInterval(this.#timer);
    this.#timer = undefined;
  }
}
