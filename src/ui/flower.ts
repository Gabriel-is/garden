/**
 * The fingerprint flower: a picture of `Vault.fingerprint` (shape, hue, petals, accent), so you can
 * recognize your own garden at a glance and notice a mistyped passphrase when you create it.
 * The flower carries about 15.6 bits; see THREAT_MODEL.md (A3). Everything here is a pure
 * function of those four numbers.
 */
import type { Fingerprint } from '../core';
import { nextId, s } from './dom';

export const OUTLINES = ['round', 'pointed', 'notched', 'spoon'] as const;
export const ARRANGEMENTS = ['single', 'double', 'sepaled', 'star'] as const;
export const HUE_NAMES = [
  'red', 'vermilion', 'orange', 'amber', 'yellow', 'lime', 'chartreuse', 'grass', 'green', 'emerald', 'jade', 'aquamarine',
  'cyan', 'sky', 'azure', 'cornflower', 'blue', 'indigo', 'violet', 'purple', 'magenta', 'fuchsia', 'rose', 'crimson',
] as const;
export const ACCENT_NAMES = [
  'dot', 'ring', 'bullseye', 'five-dot', 'cross', 'star', 'spiral', 'sunburst',
  'diamond', 'triangle', 'three-dot', 'crescent', 'ringed-plus', 'hexagon', 'seed-cluster', 'heart',
] as const;

export interface FlowerSpec {
  outline: (typeof OUTLINES)[number];
  arrangement: (typeof ARRANGEMENTS)[number];
  petals: number;
  hue: number;
  accent: number;
  /** Petal path pointing up from the origin. */
  petalPath: string;
}

const L = 48;

export function petalPath(outline: FlowerSpec['outline'], petals: number, length = L): string {
  const W = Math.min(24, Math.max(9, 72 / petals));
  const f = (n: number) => +n.toFixed(2);
  const [w, l] = [W, length];
  switch (outline) {
    case 'round':
      return `M0,0C${f(-w)},${f(-l * 0.25)} ${f(-w)},${f(-l)} 0,${f(-l)}C${f(w)},${f(-l)} ${f(w)},${f(-l * 0.25)} 0,0Z`;
    case 'pointed':
      return `M0,0C${f(-w)},${f(-l * 0.35)} ${f(-w * 0.6)},${f(-l * 0.75)} 0,${f(-l)}C${f(w * 0.6)},${f(-l * 0.75)} ${f(w)},${f(-l * 0.35)} 0,0Z`;
    case 'notched':
      return `M0,0C${f(-w)},${f(-l * 0.3)} ${f(-w * 1.1)},${f(-l)} ${f(-w * 0.35)},${f(-l)}Q0,${f(-l * 0.8)} ${f(w * 0.35)},${f(-l)}C${f(w * 1.1)},${f(-l)} ${f(w)},${f(-l * 0.3)} 0,0Z`;
    case 'spoon':
      return `M0,0C${f(-w * 0.3)},${f(-l * 0.4)} ${f(-w * 1.2)},${f(-l * 0.7)} ${f(-w * 0.6)},${f(-l)}Q0,${f(-l * 1.1)} ${f(w * 0.6)},${f(-l)}C${f(w * 1.2)},${f(-l * 0.7)} ${f(w * 0.3)},${f(-l * 0.4)} 0,0Z`;
  }
}

export function flowerSpec(fp: Fingerprint): FlowerSpec {
  const outline = OUTLINES[fp.shape & 3]!;
  return {
    outline,
    arrangement: ARRANGEMENTS[(fp.shape >> 2) & 3]!,
    petals: fp.petals,
    hue: fp.hue * 15,
    accent: fp.accent,
    petalPath: petalPath(outline, fp.petals),
  };
}

/** Words for the flower, read out by screen readers and handy for checking it over the phone. */
export function describeFlower(fp: Fingerprint): string {
  const sp = flowerSpec(fp);
  const kind = sp.arrangement === 'single' ? 'flower' : `${sp.arrangement} flower`;
  return `${HUE_NAMES[fp.hue]} ${kind} with ${sp.petals} ${sp.outline} petals and a ${ACCENT_NAMES[fp.accent]} center`;
}

const hsl = (h: number, sat: number, l: number) => `hsl(${((h % 360) + 360) % 360} ${sat}% ${l}%)`;

function polar(r: number, i: number, n: number, offset = 0): [number, number] {
  const a = ((i / n) * 360 + offset - 90) * (Math.PI / 180);
  return [+(r * Math.cos(a)).toFixed(2), +(r * Math.sin(a)).toFixed(2)];
}

function dots(n: number, r: number, size: number, fill: string, center = false): SVGElement[] {
  const out: SVGElement[] = Array.from({ length: n }, (_, i) => {
    const [x, y] = polar(r, i, n);
    return s('circle', { cx: x, cy: y, r: size, fill });
  });
  if (center) out.push(s('circle', { cx: 0, cy: 0, r: size, fill }));
  return out;
}

function poly(n: number, r: number, offset = 0): string {
  return Array.from({ length: n }, (_, i) => polar(r, i, n, offset).join(',')).join(' ');
}

function accentGlyph(accent: number, ink: string): SVGElement[] {
  const line = { stroke: ink, 'stroke-width': 2, 'stroke-linecap': 'round', fill: 'none' };
  switch (accent) {
    case 0: return [s('circle', { r: 4, fill: ink })];
    case 1: return [s('circle', { r: 6, ...line })];
    case 2: return [s('circle', { r: 7, ...line }), s('circle', { r: 2.6, fill: ink })];
    case 3: return dots(5, 6, 1.9, ink);
    case 4: return [s('path', { d: 'M-6,-6L6,6M6,-6L-6,6', ...line })];
    case 5: return [s('polygon', { points: Array.from({ length: 10 }, (_, i) => polar(i % 2 ? 3.2 : 8, i, 10).join(',')).join(' '), fill: ink })];
    case 6: return [s('path', { d: 'M0,0C1.5,-1.5 3,0 2.5,2C2,4 -1.5,4.5 -3.5,3C-6,1 -5,-3.5 -2,-5.5C1.5,-7.5 6.5,-6 7.5,-1.5', ...line })];
    case 7: return Array.from({ length: 8 }, (_, i) => {
      const [x1, y1] = polar(3, i, 8);
      const [x2, y2] = polar(8, i, 8);
      return s('line', { x1, y1, x2, y2, ...line });
    });
    case 8: return [s('polygon', { points: poly(4, 7.5), fill: ink })];
    case 9: return [s('polygon', { points: poly(3, 7.5), fill: ink })];
    case 10: return dots(3, 4.5, 2.2, ink);
    case 11: return [s('path', { d: 'M3,-7A7.5,7.5 0 1 0 3,7A5.5,5.5 0 1 1 3,-7Z', fill: ink })];
    case 12: return [s('circle', { r: 7.5, ...line }), s('path', { d: 'M0,-4V4M-4,0H4', ...line })];
    case 13: return [s('polygon', { points: poly(6, 7), ...line })];
    case 14: return dots(6, 5, 1.7, ink, true);
    default: return [s('path', { d: 'M0,6C-9,-1 -5,-8 0,-3.5C5,-8 9,-1 0,6Z', fill: ink })];
  }
}

/** Draw the flower as an SVG element. `size` is in CSS pixels. */
export function drawFlower(fp: Fingerprint, size = 160): SVGSVGElement {
  const sp = flowerSpec(fp);
  const gid = nextId('fp');
  const H = sp.hue;
  const ringFill = (id: string, a: number, b: number, len: number) =>
    s(
      'linearGradient',
      { id, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 0, y2: -len },
      s('stop', { offset: '0', 'stop-color': hsl(H, 70, a) }),
      s('stop', { offset: '1', 'stop-color': hsl(H + 14, 85, b) }),
    );
  const defs = s(
    'defs',
    {},
    ringFill(`${gid}-a`, 40, 70, L),
    ringFill(`${gid}-b`, 58, 86, L * 0.62),
    s(
      'radialGradient',
      { id: `${gid}-c` },
      s('stop', { offset: '0', 'stop-color': hsl(H + 180, 60, 96) }),
      s('stop', { offset: '1', 'stop-color': hsl(H + 180, 45, 84) }),
    ),
  );

  const n = sp.petals;
  const step = 360 / n;
  const ring = (cls: string, path: string, fill: string, offset: number, scale = 1) =>
    s(
      'g',
      { class: `ring ${cls}` },
      ...Array.from({ length: n }, (_, i) => {
        const rot = `rotate(${+(i * step + offset).toFixed(2)})`;
        const g = s('g', { class: 'petal-wrap', transform: scale === 1 ? rot : `${rot} scale(${scale})` });
        const p = s('path', { class: 'petal', d: path, fill });
        p.style.setProperty('--i', String(i));
        g.appendChild(p);
        return g;
      }),
    );

  const layers: SVGElement[] = [];
  if (sp.arrangement === 'sepaled') {
    layers.push(ring('sepals', petalPath('pointed', n * 2, L * 0.8), hsl(120 + (H % 40), 35, 42), step / 2, 0.9));
  }
  if (sp.arrangement === 'star') {
    layers.push(ring('outer', sp.petalPath, `url(#${gid}-a)`, 0));
    layers.push(ring('short', petalPath(sp.outline, n, L * 0.6), `url(#${gid}-b)`, step / 2));
  } else {
    layers.push(ring('outer', sp.petalPath, `url(#${gid}-a)`, 0));
    if (sp.arrangement === 'double') layers.push(ring('inner', sp.petalPath, `url(#${gid}-b)`, step / 2, 0.62));
  }

  const center = s(
    'g',
    { class: 'center' },
    s('circle', { r: 13, fill: `url(#${gid}-c)`, stroke: hsl(H, 50, 35), 'stroke-opacity': 0.25 }),
    ...accentGlyph(sp.accent, hsl(H + 180, 55, 30)),
  );

  const svg = s(
    'svg',
    {
      class: 'flower',
      viewBox: '-60 -60 120 120',
      width: size,
      height: size,
      role: 'img',
      'aria-label': `Your garden's flower: ${describeFlower(fp)}`,
      'data-flower': `${fp.shape}.${fp.hue}.${fp.petals}.${fp.accent}`,
    },
    defs,
    s('g', { class: 'spin' }, ...layers, center),
  );
  return svg;
}

/** A neutral closed bud shown before the garden is unlocked. It reveals nothing. */
export function drawBud(size = 160): SVGSVGElement {
  return s(
    'svg',
    { class: 'flower bud-placeholder', viewBox: '-60 -60 120 120', width: size, height: size, 'aria-hidden': 'true' },
    s('path', { class: 'bud-stem', d: 'M0,58C0,40 2,25 0,10', fill: 'none' }),
    s('path', { class: 'bud-leaf', d: 'M0,40C-14,30 -24,34 -30,26C-18,22 -8,26 0,36Z' }),
    s('path', { class: 'bud-body', d: 'M0,14C-16,6 -18,-18 0,-40C18,-18 16,6 0,14Z' }),
    s('path', { class: 'bud-sepal', d: 'M0,14C-12,10 -16,0 -14,-8C-8,-2 -4,4 0,6C4,4 8,-2 14,-8C16,0 12,10 0,14Z' }),
  );
}
