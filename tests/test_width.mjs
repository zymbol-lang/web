#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// The display columns of the browser engines (src/zymbol/width.js, ZYJS-075)
// against the Rust engines' `std/term`.
//
//   node tests/test_width.mjs
//
// width.js ports the `unicode-width` crate's rule by hand over the tables
// tools/gen_width.mjs reads out of the crate. They agree only while the port is
// right and the tables are the crate's version, and nothing else notices the day
// the crate moves. So this asks the Rust binary two things and requires the
// same answers:
//
//   1. `t::width` of every code point, as a Char and as a text of one — all
//      1 112 064 of them (surrogates are no Char);
//   2. `t::width` of 4000 texts, from a fixed seed, built out of the pieces
//      every state of the crate's machine reads: ZWJ, skin tones, regional
//      indicators, the variation selectors, keycaps, tag sequences, lam-alef,
//      Hebrew alef-lamed, Khmer coeng, Buginese, Tifinagh, Lisu, Old Turkic,
//      Kirat Rai, CR LF, control characters, jamo, combining marks.
//
// ZYMBOL_BIN picks the binary (default: ../interpreter/target/release/zymbol,
// then `zymbol` on PATH). Exit 2 when there is none.

import { execFileSync } from 'child_process';
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { strWidth, charWidth, UNICODE_VERSION, CRATE_VERSION } = await import('../src/zymbol/width.js');

let bin = process.env.ZYMBOL_BIN;
if (!bin) {
  const built = join(HERE, '../../interpreter/target/release/zymbol');
  bin = existsSync(built) ? built : 'zymbol';
}

const POOL = [
  0x61, 0x20, 0x09, 0x00, 0x7F, 0x85, 0x0D, 0x0A, 0xAD,           // ASCII, controls, CR LF, soft hyphen
  0x0301, 0x200B, 0x200D, 0x034F, 0x180B,                         // marks, ZWSP, ZWJ, transparent
  0x1F468, 0x1F469, 0x1F467, 0x2764, 0x1F3F4, 0x1F44D, 0x261D,    // emoji, bases
  0x1F3FB, 0x1F3FD,                                               // skin tones
  0x1F1EA, 0x1F1F8,                                               // regional indicators
  0xFE0F, 0xFE0E, 0xFE01, 0x2018, 0x201C, 0x231A, 0x2639,         // variation selectors and what they change
  0x31, 0x23, 0x2A, 0x20E3,                                       // keycaps
  0xE0067, 0xE0062, 0xE0031, 0xE007F,                             // tags
  0x0627, 0x0644, 0x0622, 0x0670,                                 // Arabic alef, lam, transparent mark
  0x05D0, 0x05DC,                                                 // Hebrew alef, lamed
  0x1780, 0x17D2, 0x17D8,                                         // Khmer
  0x1A10, 0x1A17, 0x1A15,                                         // Buginese
  0x2D31, 0x2D7F, 0x2D6F,                                         // Tifinagh
  0xA4FC, 0xA4F8,                                                 // Lisu
  0x10C03, 0x10C32,                                               // Old Turkic
  0x16D67, 0x16D68, 0x16D63, 0x16D69,                             // Kirat Rai
  0x1100, 0x1161, 0x11A8, 0xAC00,                                 // jamo, a syllable
  0x4E00, 0xFF21, 0x3000,                                         // wide
];
let seed = 2026;
const rand = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const texts = [];
for (let i = 0; i < 4000; i++) {
  const len = 1 + rand(8);
  const t = [];
  for (let k = 0; k < len; k++) t.push(POOL[rand(POOL.length)]);
  texts.push(t);
}

// Every code point, a line per block of 4096: its width as a Char, then as a
// text, one digit each. A surrogate has no Char, so it prints "--".
const sweep = `<# std/term => t
@ b:0..271 {
    @ k:0..4095 {
        cp = b * 4096 + k
        ? cp >= 55296 && cp <= 57343 { >> "--" } _ {
            c = |cp|
            >> t::width(c) t::width("{c}")
        }
    }
    >> ¶
}
`;
// The texts are built from their code points, so no control character ever
// stands in a source literal.
const strings = `<# std/term => t
textos = [${texts.map(t => `[${t.join(', ')}]`).join(',\n')}]
@ x:textos {
    s = ""
    @ cp:x { s = s |cp| }
    >> t::width(s) ¶
}
`;

let rustSweep, rustStrings;
const dir = mkdtempSync(join(tmpdir(), 'width-'));
try {
  writeFileSync(join(dir, 'sweep.zy'), sweep);
  writeFileSync(join(dir, 'strings.zy'), strings);
  const opts = { encoding: 'utf8', maxBuffer: 1 << 26 };
  rustSweep = execFileSync(bin, ['run', join(dir, 'sweep.zy')], opts).split('\n');
  rustStrings = execFileSync(bin, ['run', join(dir, 'strings.zy')], opts).split('\n');
} catch (e) {
  console.error(`test_width: could not run ${bin}: ${e.message.split('\n')[0]}`);
  process.exit(2);
} finally { rmSync(dir, { recursive: true, force: true }); }

console.log(`\nwidth.js (unicode-width ${CRATE_VERSION}, Unicode ${UNICODE_VERSION}) against ${bin}`);
let failed = 0;

let bad = null, n = 0;
for (let b = 0; b <= 271 && !bad; b++) {
  const line = rustSweep[b] ?? '';
  for (let k = 0; k < 4096; k++) {
    const cp = b * 4096 + k;
    const r = line.slice(2 * k, 2 * k + 2);
    const j = cp >= 0xD800 && cp <= 0xDFFF ? '--' : `${charWidth(cp)}${strWidth(String.fromCodePoint(cp))}`;
    if (r !== j) { bad = { cp, r, j }; break; }
    if (j !== '--') n++;
  }
}
if (bad) {
  failed++;
  console.log(`  FAIL U+${bad.cp.toString(16).toUpperCase()}: rust ${bad.r} js ${bad.j} (Char, then text of one)`);
} else console.log(`  ok   ${n} code points, as a Char and as a text, measured alike`);

const i = texts.findIndex((t, k) => String(strWidth(String.fromCodePoint(...t))) !== rustStrings[k]);
if (i >= 0) {
  failed++;
  const t = texts[i];
  console.log(`  FAIL text ${i}: [${t.map(c => c.toString(16)).join(' ')}] — rust ${rustStrings[i]} js ${strWidth(String.fromCodePoint(...t))}`);
} else {
  const sums = texts.filter(t => strWidth(String.fromCodePoint(...t)) !== t.reduce((a, c) => a + strWidth(String.fromCodePoint(c)), 0)).length;
  console.log(`  ok   ${texts.length} texts measured alike, ${sums} of them not the sum of their characters`);
}

if (failed) {
  console.log('  regenerate with tools/gen_width.mjs from the unicode-width of interpreter/Cargo.lock, and compare width.js with its tables.rs');
  process.exit(1);
}
console.log('\nall passed');
