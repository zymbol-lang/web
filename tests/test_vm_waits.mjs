#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// The browser's VM waits wherever a program waits (GAP-VMJS-001).
//
// A page has to wait for a line, for a time, or for the end of its slice, and the
// machine waits by returning to it. The functions `$^`, `$>`, `$|`, `$<` and `$/`
// call have to be able to do it too: they were run on a nested JavaScript call,
// which cannot be left half way, and a `<<` in one ended the program with
// «not yet». Asked here of the playground's own entry point, against zymbol.js.
import { runZymbol } from '../src/zymbol/zymbol.js';
import { runZymbolVM } from '../src/zymbol/zymbol_vm.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (ok) console.log(`✓ ${name}`);
  else { failed++; console.log(`✗ ${name}${detail ? `\n    ${detail}` : ''}`); }
};

const SORT = 'v = [3, 1, 2]\ns = v$^ (x, y -> {\n    << "{x} < {y}? " r\n    @~ 1\n    <~ r == "s"\n})\n>> s ¶\n';
const SPLIT = 'u = ("a,b" $/ \',\') $> (p -> {\n    << "{p}: " q\n    <~ (p $+ q)\n})\n>> u ¶\n'
  + 'k = ("a,b" $/ \',\') $| (p -> {\n    << "{p}? " q\n    <~ q == "s"\n})\n>> k ¶\n'
  + 'j = ("a,b" $/ \',\') $< ("", (acc, p -> {\n    << "{p}! " q\n    <~ (acc $+ q)\n}))\n>> j ¶\n';
const CAUGHT = 'v = [3, 1, 2]\n@ _i:1..3 {\n    !? {\n        v = v$^ (x, y -> {\n            << ###(2) "n: " n\n'
  + '            <~ 10 / n > x + y\n        })\n    } :! { >> _err ¶ }\n    >> v ¶\n}\n';
const NESTED = 'v = [[2, 1], [1, 0]]\ns = v$^ (x, y -> {\n    a = x$^ (p, q -> { << "" r\n        <~ r == "s" })\n    <~ a[1] < y[1]\n})\n>> s ¶\n';

async function run(engine, src, lines, opts = {}) {
  let out = '';
  const rest = [...lines];
  const input = () => new Promise(r => setTimeout(() => r(rest.shift() ?? null), 1));
  const r = await engine(src, input, t => { out += t; }, null, 'main.zy', null, [], { onError: t => { out += `[${t}]`; }, ...opts });
  return { out, r };
}

for (const [name, src, lines] of [
  ['`<<` and `@~` in the comparator of `$^`', SORT, ['n', 's', 's', 'n', 'n', 's']],
  ['`<<` in what `$/` and `$>` `$|` `$<` call', SPLIT, ['1', '2', 'n', 's', 'x', 'y']],
  ['an error after a wait is caught, and the array is as it was', CAUGHT, ['xx', '0', '5', '0', '0']],
  ['a sort inside the comparator of another', NESTED, ['s', 'n', 's', 'n', 's']],
]) {
  const js = await run(runZymbol, src, lines), vm = await run(runZymbolVM, src, lines);
  check(name, js.out === vm.out && !vm.out.includes('not yet'), `zymbol.js: ${JSON.stringify(js.out)}\n    zymbol_vm.js: ${JSON.stringify(vm.out)}`);
}

// A sort that never ends lets the page answer, so that ■ Stop can stop it.
{
  const endless = 's = [2, 1]$^ (x, y -> {\n    n = 0\n    @ { n = n + 1 }\n    <~ x < y\n})\n>> s ¶\n';
  let ticks = 0;
  const timer = setInterval(() => ticks++, 1);
  const { r } = await run(runZymbolVM, endless, [], { sliceSteps: 20_000, shouldStop: () => ticks > 5 });
  clearInterval(timer);
  check('a comparator that never ends can be stopped', r.stopped === true, JSON.stringify(r));
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
