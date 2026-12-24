// SPDX-License-Identifier: AGPL-3.0-only
// What the TUI canvas decides before it draws: how a text falls into cells, and which ink a
// color is painted with. Pure on purpose — no canvas and no document — so Node can test it.

import { graphemes } from '../zymbol/graphemes.js';
import { strWidth } from '../zymbol/width.js';

/**
 * A text as the cells it takes: one `{ text, width }` per extended grapheme cluster, with
 * the width std/term gives it. A program lays its screen out with std/term, so a canvas that
 * steps code point by code point disagrees with it wherever a letter is written with several:
 * Chaturanga's Devanagari lost its joined forms and pushed the right border off its column.
 * `'\n'` comes back as itself with width 0.
 */
export function cellsOf(text) {
  if (/^[\x20-\x7e]*$/.test(text)) return Array.from(text, ch => ({ text: ch, width: 1 }));
  return graphemes(text).map(g => g === '\r\n' ? { text: '\n', width: 0 }
    : { text: g, width: g === '\n' ? 0 : strWidth(g) });
}

const channel = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

/** The WCAG contrast ratio of two `[r, g, b]` colors, 1 to 21. */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * The ink for a color a program asked for, on a light default background. Terminal programs
 * are written for a dark one: white, yellow and light grey vanish on the light theme, and
 * Serpiente's menu lost most of its lines. A color that can be read is left as it was asked;
 * a grey that cannot is mirrored, so the brightest stays the strongest, and any other color
 * is darkened, keeping its hue, until it can be read.
 */
export function inkOnLight(rgb, bg) {
  if (contrast(rgb, bg) >= 3) return rgb;
  const [r, g, b] = rgb;
  if (r === g && g === b) return [255 - r, 255 - g, 255 - b];
  let ink = rgb;
  for (let k = 0.95; k > 0 && contrast(ink, bg) < 4.5; k -= 0.05) ink = rgb.map(v => Math.round(v * k));
  return ink;
}
