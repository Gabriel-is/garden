/** Line icons, drawn as SVG elements (no icon font, no external sprite). */
import { s } from './dom';

type Spec = [tag: 'path' | 'circle' | 'rect', attrs: Record<string, string | number>];
const p = (d: string): Spec => ['path', { d }];

const ICONS: Record<string, Spec[]> = {
  lock: [['rect', { x: 4, y: 11, width: 16, height: 10, rx: 2.5 }], p('M8 11V7a4 4 0 0 1 8 0v4')],
  unlock: [['rect', { x: 4, y: 11, width: 16, height: 10, rx: 2.5 }], p('M8 11V7a4 4 0 0 1 7.8-1.2')],
  sliders: [p('M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6')],
  download: [p('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3')],
  upload: [p('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12')],
  eye: [p('M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z'), ['circle', { cx: 12, cy: 12, r: 3 }]],
  eyeOff: [
    p('M17.9 17.9A10 10 0 0 1 12 19.5C5.5 19.5 1.5 12 1.5 12a18 18 0 0 1 4.6-5.6M9.9 4.7A9.6 9.6 0 0 1 12 4.5C18.5 4.5 22.5 12 22.5 12a18 18 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2M2 2l20 20'),
  ],
  copy: [['rect', { x: 9, y: 9, width: 12, height: 12, rx: 2.5 }], p('M5 15H4.5A2.5 2.5 0 0 1 2 12.5v-8A2.5 2.5 0 0 1 4.5 2h8A2.5 2.5 0 0 1 15 4.5V5')],
  plus: [p('M12 5v14M5 12h14')],
  dice: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 4 }], ['circle', { cx: 8.5, cy: 8.5, r: 1.2 }], ['circle', { cx: 15.5, cy: 15.5, r: 1.2 }], ['circle', { cx: 12, cy: 12, r: 1.2 }]],
  x: [p('M18 6L6 18M6 6l12 12')],
  rotate: [p('M21 4v6h-6M20.5 15a9 9 0 1 1-2.1-9.4L21 10')],
  check: [p('M20 6L9 17l-5-5')],
  shield: [p('M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z')],
  trash: [p('M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2')],
  edit: [p('M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z')],
  sprout: [p('M12 21v-9M12 12c0-4-3-7-8-7 0 4 3 7 8 7zM12 14c0-4 3-7 8-7 0 4-3 7-8 7z')],
  words: [p('M4 6h16M4 12h10M4 18h13')],
  image: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 3 }], ['circle', { cx: 8.5, cy: 8.5, r: 1.5 }], p('M21 15l-5-5L5 21')],
};

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, size = 20): SVGSVGElement {
  return s(
    'svg',
    {
      class: 'icon',
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.9,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    },
    ...(ICONS[name] ?? []).map(([tag, attrs]) => s(tag, attrs)),
  );
}
