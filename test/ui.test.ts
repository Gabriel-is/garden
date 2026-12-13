import { describe, expect, it, vi } from 'vitest';
import { ADJECTIVES, generateHexColor, generateName, NOUNS, pick, pickN, randomInt } from '../legacy/word-lists';
import { DEFAULT_POLICY } from '../src/core';
import { policySummary, samePolicy } from '../src/ui/components';
import { ACCENT_NAMES, describeFlower, flowerSpec, HUE_NAMES, OUTLINES, petalPath } from '../src/ui/flower';
import { randomSeedLook } from '../src/ui/names';
import { safeColor, shade, variety } from '../src/ui/plant';
import { charsetBits, estimate, formatDuration, MIN_SCORE, suggestPassphrase, wordBits } from '../src/ui/strength';
import { readFileSync } from 'node:fs';
import { addIntegrity, CSP, serviceWorker } from '../tools/vite-garden';

describe('word lists use crypto.getRandomValues', () => {
  it('never calls Math.random', () => {
    const spy = vi.spyOn(Math, 'random');
    for (let i = 0; i < 200; i++) {
      generateName();
      generateHexColor();
      pick(ADJECTIVES);
      pickN(NOUNS, 5);
      randomSeedLook();
    }
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('randomInt stays in range and covers it roughly uniformly', () => {
    const counts = new Array(7).fill(0);
    for (let i = 0; i < 7000; i++) counts[randomInt(7)]++;
    for (const c of counts) expect(c).toBeGreaterThan(800);
    expect(() => randomInt(0)).toThrow();
    expect(() => randomInt(1.5)).toThrow();
    expect(randomInt(1)).toBe(0);
  });

  it('pickN returns distinct elements and colors are hex', () => {
    const picked = pickN(ADJECTIVES, 20);
    expect(new Set(picked).size).toBe(20);
    expect(generateHexColor()).toMatch(/^#[0-9A-F]{6}$/);
    expect(() => pick([])).toThrow();
  });
});

describe('passphrase strength', () => {
  it('rates common and short passphrases weak', () => {
    expect(estimate('password123').score).toBeLessThan(MIN_SCORE);
    expect(estimate('P@ssw0rd!!').score).toBeLessThan(MIN_SCORE);
    expect(estimate('aaaaaaaaaaaa').score).toBe(0);
    expect(estimate('abcdefghijkl').score).toBeLessThan(MIN_SCORE);
    expect(estimate('short').hint).toMatch(/at least 10/);
  });

  it('models dictionary words when the passphrase is split into words', () => {
    // Four BIP39 words: the attacker's model is 4 × 11 bits, not 28 characters.
    expect(estimate('abandon ability absent acoustic').bits).toBe(44);
    // Non-BIP39 dictionary-looking words are capped at 17 bits each.
    expect(estimate('correct horse battery staple').bits).toBeLessThanOrEqual(4 * 17);
    expect(wordBits('apple apple')).toBe(22);
    expect(charsetBits('')).toBe(0);
  });

  it('suggested passphrases are 6 BIP39 words and rate excellent', () => {
    for (let i = 0; i < 20; i++) {
      const p = suggestPassphrase();
      expect(p.split('-')).toHaveLength(6);
      const st = estimate(p);
      expect(st.bits).toBeGreaterThanOrEqual(64);
      expect(st.score).toBe(4);
    }
  });

  it('formats durations', () => {
    expect(formatDuration(5)).toBe('seconds');
    expect(formatDuration(7200)).toBe('2.0 hours');
    expect(formatDuration(3.15e7 * 2e9)).toBe('2.0 billion years');
    expect(formatDuration(1e30)).toMatch(/universe/);
  });
});

describe('fingerprint flower', () => {
  const all = () => {
    const out = [];
    for (let shape = 0; shape < 16; shape++)
      for (let hue = 0; hue < 24; hue++)
        for (let petals = 3; petals <= 10; petals++) for (let accent = 0; accent < 16; accent++) out.push({ shape, hue, petals, accent });
    return out;
  };

  it('gives every one of the 49,152 fingerprints a distinct description', () => {
    const seen = new Set(all().map(describeFlower));
    expect(seen.size).toBe(16 * 24 * 8 * 16);
  });

  it('is a pure function of the fingerprint', () => {
    const fp = { shape: 5, hue: 7, petals: 6, accent: 9 }; // shape 5: outline 1 (pointed), arrangement 1 (double)
    expect(flowerSpec(fp)).toEqual(flowerSpec({ ...fp }));
    expect(flowerSpec(fp).arrangement).toBe('double');
    expect(flowerSpec(fp).outline).toBe('pointed');
    expect(describeFlower(fp)).toBe(`${HUE_NAMES[7]} double flower with 6 pointed petals and a ${ACCENT_NAMES[9]} center`);
  });

  it('draws valid petal paths for every outline and petal count', () => {
    for (const o of OUTLINES)
      for (let n = 3; n <= 10; n++) {
        const d = petalPath(o, n);
        expect(d).toMatch(/^M0,0/);
        expect(d).not.toMatch(/NaN|Infinity/);
      }
  });
});

describe('plants are cosmetic only', () => {
  it('sanitizes colors and shades them', () => {
    expect(safeColor('#AbCdEf')).toBe('#AbCdEf');
    expect(safeColor('red;background:url(x)')).toBe('#4f9d69');
    expect(shade('#000000', 1)).toBe('#ffffff');
    expect(shade('#ffffff', -1)).toBe('#000000');
  });

  it('varies within bounds by public id', () => {
    for (const id of ['a', 'b', '0123456789abcdef', 'preview']) {
      const v = variety(id);
      expect(v.petals).toBeGreaterThanOrEqual(5);
      expect(v.petals).toBeLessThanOrEqual(8);
      expect(Math.abs(v.lean)).toBeLessThanOrEqual(6);
    }
  });
});

describe('policy helpers', () => {
  it('summarizes and compares policies', () => {
    expect(policySummary(DEFAULT_POLICY)).toBe('32 · aA1#');
    expect(policySummary({ ...DEFAULT_POLICY, length: 6, lower: 'off', upper: 'off', symbols: 'off', symbolSet: '' })).toBe('6 · 1');
    expect(samePolicy(DEFAULT_POLICY, { ...DEFAULT_POLICY, symbolSet: [...DEFAULT_POLICY.symbolSet].reverse().join('') })).toBe(true);
    expect(samePolicy(DEFAULT_POLICY, { ...DEFAULT_POLICY, length: 31 })).toBe(false);
  });
});

describe('build hardening', () => {
  it('has a strict CSP', () => {
    expect(CSP).toContain("script-src 'self'");
    expect(CSP).toContain("default-src 'none'");
    expect(CSP).toContain("require-trusted-types-for 'script'");
    expect(CSP).not.toMatch(/unsafe|https?:|\*/);
  });

  it('adds SRI to local scripts and stylesheets only', () => {
    const html = [
      '<script type="module" crossorigin src="./assets/a.js"></script>',
      '<link rel="stylesheet" crossorigin href="./assets/a.css">',
      '<link rel="icon" href="./icon.svg">',
      '<script src="https://evil.example/x.js"></script>',
    ].join('\n');
    const out = addIntegrity(html, (u) => Buffer.from(u));
    expect(out.match(/integrity="sha384-[A-Za-z0-9+/=]+"/g)).toHaveLength(2);
    expect(out.match(/crossorigin/g)).toHaveLength(2);
    expect(out).toContain('<link rel="icon" href="./icon.svg">');
    expect(out).toContain('<script src="https://evil.example/x.js">');
  });

  it('service worker precaches exactly the given files and only same-origin GETs', () => {
    const sw = serviceWorker(['index.html', 'assets/a.js'], 'abc');
    expect(sw).toContain("'walled-garden-abc'");
    expect(sw).toContain('"./assets/a.js"');
    expect(sw).toContain("req.method !== 'GET'");
    expect(sw).toContain('self.location.origin');
  });
});

describe('hosting headers (vercel.json)', () => {
  const cfg = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const all = cfg.headers.find((h: { source: string }) => h.source === '/(.*)').headers as { key: string; value: string }[];
  const get = (k: string) => all.find((h) => h.key === k)?.value;

  it('sends the same CSP as the meta tag, plus frame-ancestors', () => {
    expect(get('Content-Security-Policy')).toBe(`${CSP}; frame-ancestors 'none'`);
  });

  it('sends the other hardening headers', () => {
    expect(get('X-Content-Type-Options')).toBe('nosniff');
    expect(get('X-Frame-Options')).toBe('DENY');
    expect(get('Referrer-Policy')).toBe('no-referrer');
    expect(get('Strict-Transport-Security')).toMatch(/max-age=\d{7,}/);
  });

  it('never lets the service worker or index.html go stale in caches', () => {
    const nc = cfg.headers.find((h: { source: string }) => h.source.includes('sw.js'));
    expect(nc.source).toContain('index.html');
    expect(nc.headers[0].value).toBe('no-cache');
  });
});
