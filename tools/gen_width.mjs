#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Generate src/zymbol/width_tables.js — the tables `std/term` measures display
// columns with in the two browser engines (ZYJS-075) — from the `tables.rs` of
// the `unicode-width` crate the Rust engines are built with.
//
//   node tools/gen_width.mjs <unicode-width-dir>           # write the tables
//   node tools/gen_width.mjs <unicode-width-dir> --check   # exit 1 if not current
//
// <unicode-width-dir> is the crate's source, e.g.
// ~/.cargo/registry/src/index.crates.io-*/unicode-width-0.2.2 — the version in
// interpreter/Cargo.lock. The crate generates its own tables from the Unicode
// Character Database with a script of its own (scripts/unicode.py), and the
// width of a string is a state machine over them (`width_in_str`), so reading
// its tables is the only way to give the same answer: deriving them again from
// the UCD would be a second implementation of that script. Only the tables of
// the default, non-CJK width are taken: `UnicodeWidthStr::width` is that one.
//
// The logic that reads the tables is ported by hand, in src/zymbol/width.js;
// tests/test_width.mjs holds both to the Rust binary.

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'src', 'zymbol', 'width_tables.js');
const [dir, flag] = process.argv.slice(2);
const TABLES = dir && join(dir, 'src', 'tables.rs');
if (!TABLES || !existsSync(TABLES)) {
  console.error('usage: node tools/gen_width.mjs <unicode-width-dir> [--check]');
  process.exit(2);
}
const src = readFileSync(TABLES, 'utf8');
const crate = /unicode-width-(\d+\.\d+\.\d+)/.exec(dir)?.[1] ?? '?';
const ver = /UNICODE_VERSION: \(u8, u8, u8\) = \((\d+), (\d+), (\d+)\)/.exec(src);
if (!ver) throw new Error('UNICODE_VERSION not found');
const unicode = ver.slice(1).join('.');

/** The body of `static NAME ... = [ ... ];`, with the rows a `cjk` feature adds left out. */
function body(name) {
  const at = src.indexOf(`static ${name}:`);
  if (at < 0) throw new Error(`static ${name} not found`);
  const open = src.indexOf('= ', at) + 2;
  let i = src.indexOf('[', open), depth = 0, end = -1;
  for (let k = i; k < src.length; k++) {
    if (src[k] === '[') depth++;
    else if (src[k] === ']' && --depth === 0) { end = k; break; }
  }
  return src.slice(i + 1, end).replace(/#\[cfg\(feature = "cjk"\)\]\s*\[[^\]]*\],?/g, '');
}
const nums = s => (s.match(/0x[0-9A-Fa-f]+|\b\d+\b/g) ?? []).map(Number);

/** A table of rows of bytes, flattened, checked to be `rows × width`. */
function bytes(name, width) {
  const b = nums(body(name));
  if (b.length % width) throw new Error(`${name}: ${b.length} is not rows of ${width}`);
  return b;
}
const hexOf = b => b.map(x => x.toString(16).padStart(2, '0')).join('');

/** `([lo0, lo1, lo2], [hi0, hi1, hi2])` little-endian triples → `[lo, hi]`. */
function triples(name) {
  const n = nums(body(name));
  const out = [];
  for (let k = 0; k < n.length; k += 6) {
    out.push([n[k] | n[k + 1] << 8 | n[k + 2] << 16, n[k + 3] | n[k + 4] << 8 | n[k + 5] << 16]);
  }
  return out;
}

/** `(lo, hi)` pairs of a leaf. */
function pairs(name) {
  const n = nums(body(name));
  const out = [];
  for (let k = 0; k < n.length; k += 2) out.push([n[k], n[k + 1]]);
  return out;
}

/** The `0xNN => &LEAF_k` (or `=> k`) arms of a function: which leaf a block reads. */
function arms(fn, re) {
  const at = src.indexOf(`pub fn ${fn}(`);
  if (at < 0) throw new Error(`fn ${fn} not found`);
  const end = src.indexOf('\n}\n', at);
  return [...src.slice(at, end).matchAll(re)].map(m => [Number(m[1]), m[2]]);
}

const root = bytes('WIDTH_ROOT', 256);
const middle = bytes('WIDTH_MIDDLE', 64);
const leaves = bytes('WIDTH_LEAVES', 32);
// Every index the root and the middle hold must land inside the next table:
// a cjk row left in, or one left out that the default needs, shows up here.
if (Math.max(...root) >= middle.length / 64) throw new Error('WIDTH_ROOT points past WIDTH_MIDDLE');
if (Math.max(...middle) >= leaves.length / 32) throw new Error('WIDTH_MIDDLE points past WIDTH_LEAVES');

const emoji = bytes('EMOJI_PRESENTATION_LEAVES', 128);
const emojiIndex = arms('starts_emoji_presentation_seq', /(0x[0-9A-F]+) => (\d+),/g)
  .map(([top, k]) => [top, Number(k)]);
const textPres = arms('starts_non_ideographic_text_presentation_seq', /(0x[0-9A-F]+) => &(TEXT_PRESENTATION_LEAF_\d+),/g)
  .map(([top, leaf]) => [top, pairs(leaf)]);
const modBase = arms('is_emoji_modifier_base', /(0x[0-9A-F]+) => &(EMOJI_MODIFIER_LEAF_\d+),/g)
  .map(([top, leaf]) => [top, pairs(leaf)]);
const nonTransparent = triples('NON_TRANSPARENT_ZERO_WIDTHS');

const h = n => '0x' + n.toString(16).toUpperCase();
const ranges = rs => '[' + rs.map(([a, b]) => `[${h(a)}, ${h(b)}]`).join(', ') + ']';
const wrap = (s, w = 96) => s.match(new RegExp(`.{1,${w}}`, 'g')).map(l => `  '${l}'`).join(' +\n');

const out = `// SPDX-License-Identifier: AGPL-3.0-only
// GENERATED by tools/gen_width.mjs from the \`unicode-width\` crate ${crate}
// (src/tables.rs, Unicode ${unicode}) — do not edit. Regenerate with:
//   node tools/gen_width.mjs <unicode-width-dir>
//
// The data of the crate's non-CJK width, the one \`UnicodeWidthStr::width\`
// uses, for src/zymbol/width.js. The crate is The Rust Project Developers',
// under MIT OR Apache-2.0; the tables are its own, read as they are.

export const UNICODE_VERSION = '${unicode}';
export const CRATE_VERSION = '${crate}';

const hex = s => Uint8Array.from(s.match(/../g), x => parseInt(x, 16));

/** 256 bytes: code point >> 13 → a row of WIDTH_MIDDLE. */
export const WIDTH_ROOT = hex(
${wrap(hexOf(root))});

/** Rows of 64: (code point >> 7) & 0x3F → a row of WIDTH_LEAVES. */
export const WIDTH_MIDDLE = hex(
${wrap(hexOf(middle))});

/** Rows of 32 bytes, four 2-bit widths each; 3 means "look at the special cases". */
export const WIDTH_LEAVES = hex(
${wrap(hexOf(leaves))});

/** Zero-width code points that are not Joining_Type=Transparent, as sorted ranges. */
export const NON_TRANSPARENT_ZERO_WIDTHS = ${ranges(nonTransparent)};

/** Rows of 128 bytes, a 1024-bit map each: may this code point start an emoji presentation sequence. */
export const EMOJI_PRESENTATION_LEAVES = hex(
${wrap(hexOf(emoji))});

/** code point >> 10 → the row of EMOJI_PRESENTATION_LEAVES. */
export const EMOJI_PRESENTATION_INDEX = new Map([${emojiIndex.map(([a, b]) => `[${h(a)}, ${b}]`).join(', ')}]);

/** code point >> 8 → ranges of its low byte that start a non-ideographic text presentation sequence. */
export const TEXT_PRESENTATION = new Map([
${textPres.map(([a, rs]) => `  [${h(a)}, ${ranges(rs)}],`).join('\n')}
]);

/** code point >> 8 → ranges of its low byte that are Emoji_Modifier_Base. */
export const EMOJI_MODIFIER_BASE = new Map([
${modBase.map(([a, rs]) => `  [${h(a)}, ${ranges(rs)}],`).join('\n')}
]);
`;

if (flag === '--check') {
  const now = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  if (now !== out) { console.error(`${OUT} is not current: regenerate it`); process.exit(1); }
  console.log(`width_tables.js is current (unicode-width ${crate}, Unicode ${unicode})`);
} else {
  writeFileSync(OUT, out);
  console.log(`wrote ${OUT}: unicode-width ${crate}, Unicode ${unicode}; ` +
    `${middle.length / 64} middle rows, ${leaves.length / 32} leaves, ${emoji.length / 128} emoji rows`);
}
