#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// The TUI canvas's text: the cells a text takes and the ink of a color on the light theme.
//
//   node tests/test_canvas_text.mjs
//
// Both were found by looking at the games on 2026-12-23, not by a test: the menus ran, and
// could not be read. Pixels stay out of here; what they are drawn from does not.

import { cellsOf, contrast, inkOnLight } from '../src/playground/canvas-text.js';
import { strWidth } from '../src/zymbol/width.js';

let failures = 0;
function check(label, ok, detail = '') {
  if (!ok) { failures++; console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`); }
}

// What the canvas advances is what std/term told the program.
for (const s of ['abc │', 'चतुरङ्गम्', 'अष्टापदम् · ८ × ८', '囲碁 ⚫⚪', 'e\u0301│', '👨‍👩‍👧│', '한국어', 'Привет', '']) {
  const cells = cellsOf(s);
  check(`'${s}' keeps its text`, cells.map(c => c.text).join('') === s);
  const sum = cells.reduce((n, c) => n + c.width, 0);
  check(`'${s}' takes the columns std/term says`, sum === strWidth(s), `${sum} vs ${strWidth(s)}`);
}
check('a letter written with two code points is one cell', cellsOf('e\u0301').length === 1);
check('a line break is a cell of its own', cellsOf('é\né').map(c => c.text).join('|') === 'é|\n|é');
check('CR LF is one line break', cellsOf('é\r\né')[1].text === '\n');

// Every one of the 256 colors can be read on the light theme's background.
const BG = [248, 248, 248];
const levels = [0, 95, 135, 175, 215, 255];
const colors = [[192, 192, 192], [128, 128, 128], [255, 0, 0], [0, 255, 0], [255, 255, 0], [0, 0, 255], [255, 0, 255], [0, 255, 255]];
for (const r of levels) for (const g of levels) for (const b of levels) colors.push([r, g, b]);
for (let i = 0; i < 24; i++) colors.push([i * 10 + 8, i * 10 + 8, i * 10 + 8]);
for (const c of colors) check(`rgb(${c}) can be read`, contrast(inkOnLight(c, BG), BG) >= 3, contrast(inkOnLight(c, BG), BG).toFixed(2));
check('a color that can be read is left alone', String(inkOnLight([128, 0, 0], BG)) === '128,0,0');
check('white becomes the strongest ink', contrast(inkOnLight([255, 255, 255], BG), BG) > 15);

console.log(failures === 0 ? 'All canvas text tests passed' : `${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);
