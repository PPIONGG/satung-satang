import { brandColours, pigColours } from './brand';

export type IconDetail = 'full' | 'small';

type Ellipse = { cx: number; cy: number; rx: number; ry: number };

const pigBox = { centreX: 120, centreY: 121, width: 194 };

const head: Ellipse = { cx: 120, cy: 132, rx: 90, ry: 74 };
const headLight: Ellipse = { cx: 115, cy: 126, rx: 80, ry: 64 };
const faceDrop = 2;

const ears = {
  left: 'M60 86 C48 50 58 34 70 36 C84 38 98 56 100 66 Z',
  right: 'M180 86 C192 50 182 34 170 36 C156 38 142 56 140 66 Z',
  leftInner: 'M68 74 C63 55 67 47 72 48 C79 50 86 57 88 64 Z',
  rightInner: 'M172 74 C177 55 173 47 168 48 C161 50 154 57 152 64 Z',
};

const strokes: Record<IconDetail, { outline: number; sticker: number; snout: number }> = {
  full: { outline: 5, sticker: 14, snout: 4 },
  small: { outline: 8, sticker: 20, snout: 6 },
};

const pigWidthShare: Record<IconDetail, number> = { full: 0.7, small: 0.98 };

function ellipse({ cx, cy, rx, ry }: Ellipse, attributes: string): string {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${attributes}/>`;
}

function stickerBacking(detail: IconDetail): string {
  const { sticker } = strokes[detail];
  const paint = `fill="${pigColours.sticker}" stroke="${pigColours.sticker}" stroke-width="${sticker}" stroke-linejoin="round"`;
  return `<g ${paint}><path d="${ears.left}"/><path d="${ears.right}"/>${ellipse(head, '')}</g>`;
}

function earsAndHead(detail: IconDetail): string {
  const { outline } = strokes[detail];
  const earPaint = `fill="${pigColours.skin}" stroke="${pigColours.outline}" stroke-width="${outline}" stroke-linejoin="round"`;
  const innerEars =
    detail === 'full'
      ? `<path d="${ears.leftInner}" fill="${pigColours.earInner}"/><path d="${ears.rightInner}" fill="${pigColours.earInner}"/>`
      : '';
  const shine =
    detail === 'full'
      ? `<ellipse cx="74" cy="88" rx="16" ry="9" fill="#FFFFFF" opacity="0.6" transform="rotate(-30 74 88)"/>`
      : '';
  const coinSlot = `<rect x="102" y="${head.cy - head.ry + 8}" width="36" height="8" rx="4" fill="${pigColours.outline}"/>`;

  return [
    `<path d="${ears.left}" ${earPaint}/><path d="${ears.right}" ${earPaint}/>`,
    innerEars,
    ellipse(head, `fill="${pigColours.shade}"`),
    ellipse(headLight, `fill="${pigColours.skin}"`),
    shine,
    ellipse(head, `fill="none" stroke="${pigColours.outline}" stroke-width="${outline}"`),
    coinSlot,
  ].join('');
}

function face(detail: IconDetail): string {
  const small = detail === 'small';
  const cheekOpacity = small ? 0.8 : 0.55;
  const cheeks = [70, 170]
    .map((cx) => ellipse({ cx, cy: 144, rx: 13, ry: 8 }, `fill="${pigColours.cheek}" opacity="${cheekOpacity}"`))
    .join('');

  const eyeSize = small ? { rx: 11, ry: 13 } : { rx: 9, ry: 11 };
  const eyes = [92, 148].map((cx) => ellipse({ cx, cy: 114, ...eyeSize }, `fill="${pigColours.eye}"`)).join('');
  const eyeShine = small
    ? '<circle cx="88" cy="108" r="4"/><circle cx="144" cy="108" r="4"/>'
    : '<circle cx="89" cy="109" r="3.4"/><circle cx="95" cy="118" r="1.6"/><circle cx="145" cy="109" r="3.4"/><circle cx="151" cy="118" r="1.6"/>';

  const snout: Ellipse = small ? { cx: 120, cy: 152, rx: 32, ry: 23 } : { cx: 120, cy: 148, rx: 27, ry: 19 };
  const nostril = small ? { rx: 5.5, ry: 8.5, gap: 11 } : { rx: 4, ry: 6.5, gap: 9 };
  const nostrils = [-1, 1]
    .map((side) =>
      ellipse(
        { cx: snout.cx + side * nostril.gap, cy: snout.cy, rx: nostril.rx, ry: nostril.ry },
        `fill="${pigColours.nostril}"`,
      ),
    )
    .join('');
  const smile = small
    ? ''
    : `<path d="M111 175 q9 8 18 0" fill="none" stroke="${pigColours.outline}" stroke-width="4" stroke-linecap="round"/>`;

  return [
    `<g transform="translate(0 ${faceDrop})">`,
    cheeks,
    eyes,
    `<g fill="#FFFFFF">${eyeShine}</g>`,
    ellipse(snout, `fill="${pigColours.snout}" stroke="${pigColours.outline}" stroke-width="${strokes[detail].snout}"`),
    nostrils,
    smile,
    '</g>',
  ].join('');
}

export function appIconSvg(size: number, detail: IconDetail): string {
  const scale = (size * pigWidthShare[detail]) / pigBox.width;
  const offsetX = size / 2 - pigBox.centreX * scale;
  const offsetY = size / 2 - pigBox.centreY * scale;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
    `<rect width="${size}" height="${size}" fill="${brandColours.primary}"/>`,
    `<g transform="translate(${offsetX} ${offsetY}) scale(${scale})">`,
    stickerBacking(detail),
    earsAndHead(detail),
    face(detail),
    '</g></svg>',
  ].join('');
}
