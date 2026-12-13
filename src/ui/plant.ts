/**
 * A seed drawn as a plant. Its look comes only from cosmetic, user-chosen metadata (color, emoji,
 * image) and from the seed's public random id (for a little variety). Nothing here touches key
 * bytes or derived passwords, and the bloom animation is the same every time.
 */
import type { SeedMeta } from '../vault';
import { nextId, s } from './dom';

export const SAFE_COLOR = /^#[0-9a-f]{6}$/i;

export function safeColor(c: string): string {
  return SAFE_COLOR.test(c) ? c : '#4f9d69';
}

/** Mix a hex color toward white (t > 0) or black (t < 0). */
export function shade(hex: string, t: number): string {
  const c = safeColor(hex);
  const ch = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const target = t >= 0 ? 255 : 0;
  const k = Math.abs(t);
  return '#' + ch.map((v) => Math.round(v + (target - v) * k).toString(16).padStart(2, '0')).join('');
}

/** Small cosmetic variation from the seed's id (random, public, unrelated to the key). */
export function variety(id: string): { petals: number; lean: number; height: number } {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const u = h >>> 0;
  return { petals: 5 + (u % 4), lean: ((u >>> 3) % 13) - 6, height: (u >>> 8) % 12 };
}

export type PlantState = 'open' | 'bud';

export function drawPlant(seed: Pick<SeedMeta, 'id' | 'color' | 'emoji' | 'image'>, state: PlantState = 'open'): SVGSVGElement {
  const color = safeColor(seed.color);
  const v = variety(seed.id);
  const gid = nextId('pl');
  const hx = 50 + v.lean;
  const hy = 52 - v.height;
  const stem = s('path', {
    class: 'stem',
    d: `M50,138C50,118 ${50 - v.lean * 0.4},${hy + 40} ${hx},${hy + 14}`,
    fill: 'none',
  });
  const leaves = s(
    'g',
    { class: 'leaves' },
    s('path', { class: 'leaf leaf-l', d: 'M49,112C38,100 26,104 18,96C30,90 42,96 49,106Z' }),
    s('path', { class: 'leaf leaf-r', d: `M${50 - v.lean * 0.2},96C62,84 74,88 82,80C72,74 60,80 ${51 - v.lean * 0.2},90Z` }),
  );

  const defs = s(
    'defs',
    {},
    s(
      'radialGradient',
      { id: `${gid}-p`, cx: '0', cy: '0', r: '30', gradientUnits: 'userSpaceOnUse' },
      s('stop', { offset: '0.2', 'stop-color': shade(color, -0.25) }),
      s('stop', { offset: '1', 'stop-color': shade(color, 0.35) }),
    ),
    s('clipPath', { id: `${gid}-clip` }, s('circle', { r: 12 })),
  );

  let head: SVGElement;
  if (state === 'bud') {
    // The translate sits on an outer group: a CSS animation on the inner one would override it.
    head = s(
      'g',
      { transform: `translate(${hx},${hy + 6})` },
      s(
        'g',
        { class: 'head bud' },
        s('path', { class: 'bud-body', d: 'M0,10C-12,4 -13,-14 0,-30C13,-14 12,4 0,10Z', fill: `url(#${gid}-p)` }),
        s('path', { class: 'bud-sepal', d: 'M0,10C-9,8 -12,0 -10,-6C-6,-1 -3,3 0,4C3,3 6,-1 10,-6C12,0 9,8 0,10Z' }),
      ),
    );
  } else {
    const petals = Array.from({ length: v.petals }, (_, i) => {
      const p = s('path', {
        class: 'petal',
        d: 'M0,0C-11,-6 -12,-24 0,-30C12,-24 11,-6 0,0Z',
        fill: `url(#${gid}-p)`,
        transform: `rotate(${(360 / v.petals) * i})`,
      });
      p.style.setProperty('--i', String(i));
      return p;
    });
    const face = seed.image
      ? s('image', { href: seed.image, x: -12, y: -12, width: 24, height: 24, 'clip-path': `url(#${gid}-clip)`, preserveAspectRatio: 'xMidYMid slice' })
      : s('text', { class: 'emoji', 'text-anchor': 'middle', 'dominant-baseline': 'central', y: 1 }, seed.emoji);
    head = s(
      'g',
      { class: 'head', transform: `translate(${hx},${hy})` },
      s('g', { class: 'petals' }, ...petals),
      s('circle', { class: 'face', r: 13 }),
      face,
    );
  }

  const sparkles = s(
    'g',
    { class: 'sparkles', transform: `translate(${hx},${hy})`, 'aria-hidden': 'true' },
    ...[
      [-26, -20],
      [24, -26],
      [-18, -40],
      [30, -6],
      [4, -46],
      [-32, 2],
    ].map(([x, y], i) => {
      const c = s('circle', { cx: x, cy: y, r: 2.2, fill: shade(color, 0.55) });
      c.style.setProperty('--i', String(i));
      return c;
    }),
  );

  return s(
    'svg',
    { class: `plant ${state === 'bud' ? 'is-bud' : ''}`, viewBox: '0 0 100 140', 'aria-hidden': 'true' },
    defs,
    s('ellipse', { class: 'soil', cx: 50, cy: 137, rx: 26, ry: 4 }),
    s('g', { class: 'sway' }, stem, leaves, head, sparkles),
  );
}
