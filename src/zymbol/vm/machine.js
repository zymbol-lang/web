// SPDX-License-Identifier: AGPL-3.0-only
// Part of zymbol_vm.js (a port of crates/zymbol-vm; see values.js for the notice).
//
// The machine: Rust's `VM::exec`, instruction for instruction, over the same
// bytecode. Where the Rust code clones a value this calls `retain`, where it
// drops one `release` — see values.js for why the count exists.
//
// It runs synchronously and stops in exactly two ways besides finishing: a line
// of input the host does not have yet, and the end of a time slice. Either way
// the state is all in `frames` and the register stack, so `resume` picks up
// where it left off — no `await` inside the loop, which is what made the
// tree-walker in zymbol.js slow.
//
// `case N: // Name` — N is the opcode Rust gives Name (isa.js), written as a
// literal so V8 compiles the switch to a jump table. `node tools/gen_isa.mjs
// --check` verifies every one of these labels against the Rust enum.

import {
  T_INT, T_FLOAT, T_BOOL, T_CHAR, T_UNIT, T_FUNC, T_STR, T_ARRAY, T_TUPLE, T_DICT, T_CLOSURE, T_ERROR,
  ZFloat, ZArray, ZTuple, ZDict, KeyWalk, ZFunc, ZClosure, ZError, UNIT, mkChar, tagOf,
  retain, release, cloneItems, cloneMap, charLen, codePoints,
  ASCII_BASE, repr, displayIn, numeralInt, numeralFloat, numeralBool, floatText,
  typeName, typeWord, typeLabel, typeSymbolOwned, refinedTypeSymbol, typeCount, errorMessageLen,
  cmpDirect, cmpOrder, equals, naturalCmp, naturalUnordered, parseNum, parseF64, display, mapNumeralNumber,
} from './values.js';
import { asciiDigits, asciiNumber } from './digits.js';
import { baseString, parseBaseText, parsePrefixed, isCharCode } from '../bases.js';
import {
  isInt, addInt, subInt, mulInt, negInt, absInt, intDiv, intDivRefusal, remInt, powInt, divInt, fit, intFromFloat, readInt,
  offsetOf,
} from '../int64.js';
import { roundHalfAway, roundWritten, truncWritten, fmtThousands, fmtScientific } from './format.js';
import { makeStdlib, BRIDGED } from './stdlib.js';
import { OPEN_END } from './compiler.js';
import { caretOf, CARET_RANGE, CARET_SHAPE, CARET_OUTSIDE } from '../screen.js';

const NONE = 4294967295;               // u32::MAX: no handler armed
export const MAX_ACTIVE_CALLS = 10000;   // zymbol_common::depth
const DEPTH_MESSAGE = `call depth exceeded: more than ${MAX_ACTIVE_CALLS} calls active at once`;

// ── Errors: VmError's variants, by the family each one is ────────────────────

export class VmErr {
  /** `kind` null: the family is read from the words, as `error_kind_of_message` does. */
  constructor(kind, message) { this.kind = kind; this.message = message; this.at = undefined; }
}
export class NotYet extends Error {}

// The JavaScript engine's own refusal to make a text or a collection that
// large: `##Memory` (D-35). zymbol.js's `engineMemoryRefusal`, kept here so the
// machine depends on nothing of zymbol.js.
function engineMemoryRefusal(err) {
  const m = String(err?.message ?? '');
  if (!/invalid (string|array|typed array) length|array buffer allocation failed|out of memory/i.test(m)) return null;
  return `out of memory: the browser's engine refused it (${m})`;
}

function errorKindOfMessage(message) {
  const m = message.toLowerCase();
  if (m.startsWith('out of memory')) return 'Memory';
  if (m.startsWith('call depth exceeded')) return 'Depth';
  if (m.includes('overflow') || m.includes('out of range')) return 'Range';
  if (m.includes('no key')) return 'Key';
  if (m.includes('index') || m.includes('out of bounds')) return 'Index';
  if (m.includes('type')) return 'Type';
  if (m.includes('division') || m.includes('divide by zero') || m.includes('modulo')) return 'Div';
  if (m.includes('parse')) return 'Parse';
  if (m.includes(': expected ')) return 'Type';   // a function of std/ called with the wrong types (D-15)
  return '_';
}
const kindOf = e => e.kind ?? errorKindOfMessage(e.message);

const typeMsg = m => new VmErr('Type', m);
const indexMsg = m => new VmErr('Index', m);
const parseMsg = m => new VmErr('Parse', m);
const keyMsg = m => new VmErr('Key', m);
const plainMsg = m => new VmErr('_', m);
const generic = m => new VmErr(null, m);
const typeError = (expected, got) => new VmErr('Type', `this needs ${expected} and got ${got}`);
const divZero = () => new VmErr('Div', 'division by zero');
const modZero = () => new VmErr('Div', 'modulo by zero');
const intOverflow = (a, op, b) => new VmErr('Range', `integer overflow: ${a} ${op} ${b}`);
const castOverflow = op => new VmErr('Range', `integer overflow: ${op} cannot represent this float`);
const indexOutOfBounds = (index, length, container) =>
  new VmErr('Index', `${container} index out of bounds: index ${index} for ${container} of length ${length}`);
const indexZero = () => new VmErr('Index', 'index 0 is invalid — Zymbol uses 1-based indexing (use 1 for the first element, -1 for the last)');
const undefinedFunction = i => new VmErr('_', `undefined function index ${i}`);

// The way to read a text as a number, named where a program reaches for a cast
// or for `+` instead (GAP-ZYE-008).
const TEXT_AS_NUMBER_HELP = '\nhelp: to read a text as a number, write #|text|';
const castRefusal = (op, x) =>
  `${op} requires a numeric value, got ${typeName(x)}${typeName(x) === 'String' ? TEXT_AS_NUMBER_HELP : ''}`;

function arithTypeError(op, a, b) {
  const text = typeof a === 'string' || typeof b === 'string';
  // Text beside a number may also have meant reading the text as one —
  // `"12" + 1` — and that way is named too (GAP-ZYE-008).
  const num = v => isInt(v) || isFloat(v);
  if (op === '+' && text)
    return `+ is arithmetic only — use juxtaposition to concatenate strings: "a" b "c"${num(a) || num(b) ? TEXT_AS_NUMBER_HELP : ''}`;
  if (op === '/' && text) return '/ requires numeric operands — use $/ to split strings';
  if (op === '/!' && num(a) && num(b)) return intDivRefusal(typeName(a), typeName(b));
  if (op === '^') return `power operator requires numeric operands: ${typeName(a)}, ${typeName(b)}`;
  return `arithmetic requires numeric operands: ${typeName(a)}, ${typeName(b)}`;
}
const logicalTypeError = (op, v) => `logical ${op} requires boolean operands, got ${typeName(v)}`;

function cmpOrderError(a, b, op) {
  const ta = tagOf(a), tb = tagOf(b);
  if (ta === T_STR && tb === T_INT) return parseMsg(`cannot compare string '${a}' with integer ${b} using operator '${op}'`);
  if (ta === T_INT && tb === T_STR) return parseMsg(`cannot compare integer ${a} with string '${b}' using operator '${op}'`);
  if (ta === T_STR && tb === T_FLOAT) return parseMsg(`cannot compare string '${a}' with float ${floatText(b.v)} using operator '${op}'`);
  if (ta === T_FLOAT && tb === T_STR) return parseMsg(`cannot compare float ${floatText(a.v)} with string '${b}' using operator '${op}'`);
  return typeMsg(`cannot compare values with operator '${op}': ${typeName(a)} and ${typeName(b)}`);
}

/** What every engine says of an absent key: the oldest keys, and how many more there are (GLB-185). */
function missingKeyMsg(key, dict) {
  const map = dict.toWalk();
  if (map.size === 0) return `no key '${key}' in dictionary — it is empty`;
  const told = [];
  for (const k of map.keys()) if (told.push(k) === 20) break;
  const more = map.size > told.length ? ` and ${map.size - told.length} more` : '';
  return `no key '${key}' in dictionary — available: ${told.join(', ')}${more}`;
}
const PAST_THE_END = 'internal: a loop walked past the end of its collection';
function dictNotPositional(op, firstKey) {
  const k = firstKey ?? 'clave';
  return `a dictionary is addressed by key, not by position: \`${op}\` has no meaning here\nhelp: use the key — d["${k}"], d["${k}"]$~ value, d$-["${k}"] — because adding a key changes what sits at each position`;
}
const firstKey = d => { for (const k of d.map.keys()) return k; return undefined; };
const tupleImmutableMsg = name =>
  `cannot modify tuple '${name}': tuples are immutable\nhelp: use 'new = ${name}[i]$~ value' for a functional update`;

// ── Numbers ──────────────────────────────────────────────────────────────────

/** A result past ±(2^53−1): a double rounded it, and it is computed again as a BigInt. */
const outOfDouble = r => r > Number.MAX_SAFE_INTEGER || r < -Number.MAX_SAFE_INTEGER;
/** The operation of int64.js, or `##Range` when it leaves the integers. */
function wide(f, x, op, y) {
  const r = f(x, y);
  if (r === null) throw intOverflow(x, op, y);
  return r;
}
const IMM_OP = [addInt, subInt, mulInt];   // AddIntImm SubIntImm MulIntImm
/** Rust's `f64::powf`: IEEE pow, where `1^NaN` and `(-1)^±inf` are 1 — JavaScript says NaN. */
function powf(a, b) {
  if (a === 1) return 1;
  if (a === -1 && (b === Infinity || b === -Infinity)) return 1;
  return Math.pow(a, b);
}
const rustMax = (a, b) => (Number.isNaN(a) ? b : Number.isNaN(b) ? a : Math.max(a, b));
const rustMin = (a, b) => (Number.isNaN(a) ? b : Number.isNaN(b) ? a : Math.min(a, b));

// ── Reads shared by several instructions (vm_index_get, vm_field_get, vm_len) ─

function resolve(idx, len, container) {
  if (idx === 0) throw indexZero();
  const i = offsetOf(idx, len);
  if (i < 0 || i >= len) throw indexOutOfBounds(idx, len, container);
  return i;
}

/** The i-th code point of a string, as a Char. */
function charAt(s, i) {
  let k = 0;
  for (let j = 0; j < s.length; j++) {
    const c = s.codePointAt(j);
    if (k === i) return mkChar(c);
    if (c > 0xFFFF) j++;
    k++;
  }
  throw new Error('charAt past the end');
}

function indexGet(coll, index) {
  const tc = tagOf(coll), ti = tagOf(index);
  if (tc === T_DICT && ti === T_STR) {
    if (coll.map.has(index)) return coll.map.get(index);
    throw keyMsg(missingKeyMsg(index, coll));
  }
  if (tc === T_DICT && ti === T_INT) {
    const first = firstKey(coll) ?? 'clave';
    throw typeMsg(`a dictionary is addressed by key, not by position\nhelp: use d["${first}"] — adding a key changes what sits at each position`);
  }
  if (ti === T_STR) throw typeMsg(`a String addresses a dictionary key, and this is ${typeLabel(coll)}`);
  if (ti !== T_INT) throw typeMsg(`index must be an integer, got ${typeLabel(index)}`);
  switch (tc) {
    case T_ARRAY: return coll.items[resolve(index, coll.items.length, 'array')];
    case T_TUPLE: return coll.items[resolve(index, coll.items.length, 'tuple')];
    case T_STR: {
      const e = textInfo(coll);
      return mkChar(textCodePoint(e, resolve(index, e.n, 'string')));
    }
  }
  throw typeMsg(`cannot index into ${typeLabel(coll)} — expected array, tuple, or string`);
}

function fieldGet(target, name) {
  switch (tagOf(target)) {
    case T_DICT:
      if (target.map.has(name)) return target.map.get(name);
      throw keyMsg(missingKeyMsg(name, target));
    case T_ARRAY: {
      if (/^[0-9]+$/.test(name)) return target.items[Number(name)] ?? UNIT;
      throw typeMsg(`the dot reaches a dictionary key, and this is ${typeLabel(target)}\nhelp: use d.${name} on a #(…) — for a position, use x[1]`);
    }
    case T_TUPLE:
      throw typeMsg(`a positional tuple is addressed by position, not by name: '${name}'\nhelp: use t[1] — names live in a dictionary, #(key: value)`);
  }
  throw typeMsg(`the dot reaches a dictionary key, and this is ${typeLabel(target)}\nhelp: use d.${name} on a #(…) — for a position, use x[1]`);
}

function vmLen(v) {
  switch (tagOf(v)) {
    case T_ARRAY: case T_TUPLE: return v.items.length;
    case T_STR: return textLen(v);
    case T_DICT: return v.map.size;
  }
  throw typeMsg(`cannot get length of ${typeLabel(v)} - only arrays, tuples, and strings have length`);
}

/** What a higher-order operator walks (`hof_items`): fresh items, each one more holder. */
function hofItems(coll) {
  switch (tagOf(coll)) {
    case T_ARRAY: case T_TUPLE: return cloneItems(coll.items);
    case T_STR: return codePoints(coll).map(mkChar);
    case T_DICT: return [...coll.map.keys()];
  }
  return null;
}

function hofRebuild(original, items) {
  switch (tagOf(original)) {
    case T_TUPLE: return new ZTuple(items);
    case T_STR: {
      if (items.every(v => tagOf(v) === T_CHAR || typeof v === 'string')) {
        let out = '';
        for (const v of items) out += typeof v === 'string' ? v : String.fromCodePoint(v.cp);
        return out;
      }
      return new ZArray(items);
    }
  }
  return new ZArray(items);
}

// ── Editing in place (vm_deep_set_in), through a slot: an array index or a Map key ─

const slotGet = (h, k) => (h instanceof Map ? h.get(k) : h[k]);
const slotSet = (h, k, v) => (h instanceof Map ? h.set(k, v) : (h[k] = v));
const sizeOf = c => (c.t === T_DICT ? c.map.size : c.items.length);

/**
 * The holder and key where `path` ends inside holder[key], when nothing but it
 * holds any collection on the way; null otherwise, or for a path to nowhere.
 */
function placeOf(holder, key, path) {
  for (const step of path) {
    const c = slotGet(holder, key), t = tagOf(c);
    if ((t !== T_ARRAY && t !== T_TUPLE && t !== T_DICT) || c.rc !== 1) return null;
    if (t === T_DICT) {
      if (typeof step !== 'string' || !c.map.has(step)) return null;
      holder = c.map; key = step;
    } else {
      if (!isInt(step) || step === 0) return null;
      const i = offsetOf(step, c.items.length);
      if (i < 0 || i >= c.items.length) return null;
      holder = c.items; key = i;
    }
  }
  return [holder, key];
}

/** Why `base$+ element` is refused, or null. */
function appendRefusal(base, element) {
  switch (tagOf(base)) {
    case T_ARRAY: case T_TUPLE: return null;
    case T_STR:
      return typeof element === 'string' || tagOf(element) === T_CHAR ? null
        : `$+ on string requires char or string element, got ${typeLabel(element)}`;
    case T_DICT: return '$+ is not supported on named tuples — no field name available';
  }
  return `cannot append to ${typeLabel(base)} - only arrays, tuples, and strings support $+`;
}

function cloneColl(c) {
  switch (c.t) {
    case T_ARRAY: return new ZArray(cloneItems(c.items));
    case T_TUPLE: return new ZTuple(cloneItems(c.items));
    case T_DICT: return new ZDict(cloneMap(c.map));
  }
  throw new Error('cloneColl of a non-collection');
}

// ── Reads with the operation's own words (as_int_for, ri!) ──────────────────

/** `as_int_for`: an Int, or `{what} must be an integer, got {type}`. */
function intFor(R, i, what) {
  const v = R[i];
  if (!isInt(v)) throw typeMsg(`${what} must be an integer, got ${typeLabel(v)}`);
  return v;
}
/** `ri!`: an Int for a position, or `this needs a number and got {type}`. */
function ri(R, i) {
  const v = R[i];
  if (!isInt(v)) throw typeError('a number', typeName(v));
  return v;
}
/** `vm_precision_from`: the decimal count a `*Dyn` format reads from a register. */
function precisionFrom(v) {
  if (isInt(v)) {
    if (v >= 0) return Number(v);
    throw indexMsg(`decimal count must not be negative, got ${v}`);
  }
  throw typeMsg(`decimal count must be a whole number, got ${typeLabel(v)}`);
}
/** `number_to_cut`: the number `#.N` and `#!N` work on. */
function numberToCut(v, round) {
  if (isInt(v)) return Number(v);
  if (isFloat(v)) return v.v;
  if (typeof v !== 'string')
    throw typeMsg(`${round ? 'round' : 'truncate'} expressions only work with numbers or numeric strings, got ${typeLabel(v)}`);
  const f = parseF64(asciiDigits(v.trim()));
  if (f === null) throw parseMsg(`cannot convert string '${v}' to number for ${round ? 'rounding' : 'truncation'}`);
  return f;
}

/** `vm_written_from`: the number `#,` and `#^` write — an Int stays one — or null. */
function writtenFrom(v) {
  if (isInt(v)) return v;
  if (isFloat(v)) return v.v;
  const text = asciiDigits(display(v).trim());
  return readInt(text) ?? parseF64(text);
}

// ── Text by code point ───────────────────────────────────────────────────────

/** The UTF-16 offset of the n-th code point, or the length past the end. */
function cpOffset(s, n) {
  let i = 0;
  for (let k = 0; k < n && i < s.length; k++) {
    const c = s.charCodeAt(i);
    i += c >= 0xD800 && c <= 0xDBFF ? 2 : 1;
  }
  return Math.min(i, s.length);
}
/**
 * What is known about a text addressed by position (ZYJS-076). A string is a
 * primitive in this engine, so nothing can be kept ON it, as the Rust engines
 * keep a count and crumbs on theirs: the texts last addressed keep it here,
 * and the same string — the same pointer, which `===` answers without reading
 * it — finds it again. `wide` is whether a code point takes two UTF-16 units;
 * without one, the n-th code point is the n-th unit. With one, `crumbs` holds
 * the unit where every CRUMB-th code point starts, as GLB-139's do in Rust.
 */
const CRUMB = 64;
const TEXT_SEEN = [];
const TEXT_SEEN_MAX = 4;
const TEXT_SEEN_MIN = 64;   // a short text is cheaper to walk than to remember
function textInfo(s) {
  for (let k = 0; k < TEXT_SEEN.length; k++) {
    const e = TEXT_SEEN[k];
    if (e.s.length === s.length && e.s === s) {
      if (k > 0) { TEXT_SEEN.splice(k, 1); TEXT_SEEN.unshift(e); }
      return e;
    }
  }
  let wide = false;
  for (let j = 0; j < s.length; j++) {
    const c = s.charCodeAt(j);
    if (c >= 0xD800 && c <= 0xDBFF) { wide = true; break; }
  }
  const e = { s, n: wide ? charLen(s) : s.length, wide, crumbs: null, tree: null };
  if (s.length >= TEXT_SEEN_MIN) {
    TEXT_SEEN.unshift(e);
    if (TEXT_SEEN.length > TEXT_SEEN_MAX) TEXT_SEEN.pop();
  }
  return e;
}
/** The UTF-16 offset of code point i (0-based, i < e.n) of the text e knows. */
function textOffset(e, i) {
  if (!e.wide) return i;
  if (!e.crumbs) {
    const crumbs = [];
    let k = 0;
    for (let j = 0; j < e.s.length; j++) {
      if (k % CRUMB === 0) crumbs.push(j);
      const c = e.s.charCodeAt(j);
      if (c >= 0xD800 && c <= 0xDBFF) j++;
      k++;
    }
    e.crumbs = crumbs;
  }
  let j = e.crumbs[Math.floor(i / CRUMB)];
  for (let k = i % CRUMB; k > 0; k--) {
    const c = e.s.charCodeAt(j);
    j += c >= 0xD800 && c <= 0xDBFF ? 2 : 1;
  }
  return j;
}
/**
 * A text written into position by position is kept as a tree of pieces of
 * CRUMB code points (ZYJS-076). A JavaScript string cannot be written into,
 * and the register has to hold one, so a write cut the whole text and joined
 * it again: n bytes written one by one copied n² units. Here a write rebuilds
 * its piece — CRUMB code points — and the log n joins above it, each a `+`
 * that V8 makes without copying (a cons string). The root IS the text, and is
 * what the register holds; a read goes to its piece and never flattens it.
 * The tree moves with the text it built: an old string that someone else
 * still holds is never found with a tree that has changed since.
 */
function textTree(e) {
  const leaves = [];
  for (let k = 0; k < e.n; k += CRUMB) {
    const a = textOffset(e, k);
    const b = k + CRUMB < e.n ? textOffset(e, k + CRUMB) : e.s.length;
    leaves.push(e.s.slice(a, b));
  }
  let size = 1;
  while (size < leaves.length) size *= 2;
  const nodes = new Array(2 * size).fill('');
  for (let k = 0; k < leaves.length; k++) nodes[size + k] = leaves[k];
  for (let j = size - 1; j >= 1; j--) nodes[j] = nodes[2 * j] + nodes[2 * j + 1];
  return { size, nodes };
}
/** The unit, inside its piece, where code point i (0-based) starts. */
function leafOffset(e, leaf, i) {
  const r = i % CRUMB;
  if (!e.wide) return r;
  let j = 0;
  for (let k = r; k > 0; k--) {
    const c = leaf.charCodeAt(j);
    j += c >= 0xD800 && c <= 0xDBFF ? 2 : 1;
  }
  return j;
}
/** Code point i of the text e knows, without reading the rest of it. */
function textCodePoint(e, i) {
  if (!e.tree) return e.s.codePointAt(textOffset(e, i));
  const leaf = e.tree.nodes[e.tree.size + Math.floor(i / CRUMB)];
  return leaf.codePointAt(leafOffset(e, leaf, i));
}
/**
 * Code point i becomes `piece`, which has as many units as the old one, in the
 * tree of e — built on the first write. The new text is known as e was.
 */
function textWrite(e, i, piece, width) {
  if (!e.tree) e.tree = textTree(e);
  const { size, nodes } = e.tree;
  let j = size + Math.floor(i / CRUMB);
  const leaf = nodes[j];
  const o = leafOffset(e, leaf, i);
  nodes[j] = leaf.slice(0, o) + piece + leaf.slice(o + width);
  for (j >>= 1; j >= 1; j >>= 1) nodes[j] = nodes[2 * j] + nodes[2 * j + 1];
  const out = nodes[1];
  const k = TEXT_SEEN.indexOf(e);
  if (k >= 0) TEXT_SEEN.splice(k, 1);
  const next = { s: out, n: e.n, wide: e.wide, crumbs: null, tree: e.tree };
  e.tree = null;
  TEXT_SEEN.unshift(next);
  if (TEXT_SEEN.length > TEXT_SEEN_MAX) TEXT_SEEN.pop();
  return out;
}

/** How many code points a text has, counted once while it is remembered. */
const textLen = s => (s.length < TEXT_SEEN_MIN ? charLen(s) : textInfo(s).n);
/** `textOffset`, with the end of the text a bound like any other. */
const textBound = (e, i) => (i >= e.n ? e.s.length : textOffset(e, i));
/** Remember `next` where the text it was made from was. */
function textMoved(e, next) {
  const k = TEXT_SEEN.indexOf(e);
  if (k >= 0) TEXT_SEEN.splice(k, 1);
  if (next.s.length < TEXT_SEEN_MIN) return;
  TEXT_SEEN.unshift(next);
  if (TEXT_SEEN.length > TEXT_SEEN_MAX) TEXT_SEEN.pop();
}
/**
 * `s` with `piece` at its end. When `s` is known, what is known grows with it:
 * `s = s x` beside `s$#` or `s[-1]` walked the whole text again every turn.
 */
function textGrow(s, piece) {
  const out = s + piece;
  if (s.length < TEXT_SEEN_MIN) return out;
  const e = TEXT_SEEN.find(e => e.s.length === s.length && e.s === s);
  if (e === undefined) return out;
  const p = codePoints(piece);
  const wide = e.wide || p.length < piece.length;
  let crumbs = null;
  if (e.crumbs !== null) {
    crumbs = e.crumbs;
    let at = s.length;
    for (let k = 0; k < p.length; k++) {
      if ((e.n + k) % CRUMB === 0) crumbs.push(at);
      at += p[k] > 0xFFFF ? 2 : 1;
    }
    e.crumbs = null;   // moved, as a tree is
  }
  textMoved(e, { s: out, n: e.n + p.length, wide, crumbs, tree: null });
  return out;
}
/** The text of `e` without its code points a..b (0-based, b not included). */
function textCut(e, a, b) {
  const lo = textBound(e, a);
  const out = b >= e.n ? e.s.slice(0, lo) : e.s.slice(0, lo) + e.s.slice(textBound(e, b));
  let crumbs = null;
  if (b >= e.n && e.crumbs !== null) {
    crumbs = e.crumbs;
    crumbs.length = Math.ceil(a / CRUMB);
    e.crumbs = null;
  }
  textMoved(e, { s: out, n: e.n - (b - a), wide: e.wide, crumbs, tree: null });
  return out;
}
/** The text of `e` with `piece` before its code point i, or at its end. */
function textPut(e, i, piece) {
  const at = textBound(e, i);
  const out = e.s.slice(0, at) + piece + e.s.slice(at);
  const n = charLen(piece);
  textMoved(e, { s: out, n: e.n + n, wide: e.wide || n < piece.length, crumbs: null, tree: null });
  return out;
}

function fromCps(cps) {
  let out = '';
  for (let i = 0; i < cps.length; i += 8192) out += String.fromCodePoint(...cps.slice(i, i + 8192));
  return out;
}

// ── Ranges: slice_span, range_bounds, count_span ────────────────────────────

function rangeBounds(lo, hi, len, slice) {
  if (hi === OPEN_END) hi = len;
  const loN = lo === 0 ? 0 : offsetOf(lo, len);
  const hiN = hi < 0 ? offsetOf(hi, len) + 1 : Number(hi);
  if (loN < 0 || hiN < 0 || loN > len || hiN > len)
    throw indexMsg(slice ? `slice indices out of bounds: [${lo}..${hi}] for collection of length ${len}`
      : `$-[${lo}..${hi}] out of bounds for collection of length ${len}`);
  if (loN > hiN)
    throw indexMsg(slice ? `slice start (${lo}) cannot be greater than end (${hi})`
      : `$-[start..end]: start (${lo}) cannot be greater than end (${hi})`);
  return [loN, hiN];
}
/** Up: 0-based half-open [a, b). Down: 1-based positions a down to b. */
function sliceSpan(lo, hi, len) {
  if (hi === OPEN_END) hi = len;
  const loPos = lo === 0 ? 1 : offsetOf(lo, len) + 1;
  const hiPos = hi < 0 ? offsetOf(hi, len) + 1 : Number(hi);
  if (loPos > hiPos && hiPos >= 1 && loPos <= len) return { up: false, a: loPos, b: hiPos };
  const [a, b] = rangeBounds(lo, hi, len, true);
  return { up: true, a, b };
}
function countSpan(lo, n, len) {
  const start = lo === 0 ? 0 : offsetOf(lo, len);
  if (n < 0) throw indexMsg(`slice count must be non-negative, got ${n}`);
  const end = start + Number(n);
  if (start < 0 || start > len || end > len)
    throw indexMsg(`slice indices out of bounds: [${lo}:${n}] for collection of length ${len}`);
  return [start, end];
}
/** Refuses what `$[…]` (or `$-[a..b]`) cannot be asked of, before its bounds are looked at. */
function needRun(v, form, refusal) {
  const t = tagOf(v);
  if (t === T_ARRAY || t === T_TUPLE || t === T_STR) return;
  if (t === T_DICT) throw typeMsg(dictNotPositional(form, firstKey(v)));
  throw typeMsg(refusal(typeLabel(v)));
}
const unsliceable = L => `cannot slice ${L} - only arrays, tuples, named tuples, and strings support slice`;
const noRunToRemove = L => `$-[..] requires an array, tuple, or string, got ${L}`;
function strSlice(s, lo, hi) {
  const e = textInfo(s);
  const sp = sliceSpan(lo, hi, e.n);
  if (sp.up) return s.slice(textBound(e, sp.a), textBound(e, sp.b));
  return fromCps(codePoints(s.slice(textBound(e, sp.b - 1), textBound(e, sp.a))).reverse());
}

/**
 * `0x|…|` and its siblings, and the bare bars at radix 0 (BaseConvert, D-25):
 * a base gives the text in that base, the bare bars the character. Each takes
 * a Char, an Int, or a text in any base, read by the rule `bases.js` shares
 * with zymbol.js.
 */
function baseConvert(v, radix) {
  let n;
  switch (tagOf(v)) {
    case T_CHAR: n = v.cp; break;
    case T_INT: n = v; break;
    case T_STR: {
      const r = parseBaseText(v, radix || 10);
      if (!('n' in r)) throw r.family === 'Range' ? new VmErr('Range', r.message) : parseMsg(r.message);
      n = r.n;
      break;
    }
    default:
      throw typeMsg(radix
        ? `base conversion expressions work with char, int, or string, got ${typeLabel(v)}`
        : `|…| works with char, int, or string, got ${typeLabel(v)}`);
  }
  if (radix) return baseString(n, radix);
  // A code with no character is `##Range`, without the value (GLB-113).
  if (!isCharCode(n)) throw new VmErr('Range', 'character out of range: |…| cannot represent this code');
  return mkChar(n);
}

function intStepOf(step, single, container) {
  if (isInt(step)) return step;
  if (single) throw typeMsg(`${container} update index must be an integer, got ${typeLabel(step)}`);
  throw typeMsg(`a navigation step is a position (Int) or a dictionary key (String), got ${typeLabel(step)}`);
}

// ── `$/` parts, the terminal, the shell ──────────────────────────────────────

/** The parts of `s $/ sep`, as StrSplit makes them — the fused forms' first half. */
function splitParts(sv, sep) {
  if (typeof sv !== 'string') throw typeMsg(`$/ requires a string on the left, got ${typeLabel(sv)}`);
  if (tagOf(sep) === T_CHAR) return sv.split(String.fromCodePoint(sep.cp));
  if (typeof sep === 'string') {
    if (sep === '') throw indexMsg('$/ delimiter must not be empty');
    return sv.split(sep);
  }
  throw typeMsg(`$/ delimiter must be a char or string, got ${typeLabel(sep)}`);
}

/** `vm_extract_pos`: (row, column) and the style a `>>~` position tuple carries. */
function extractPos(v) {
  const none = { at: null, style: { bold: false, italic: false, underline: false, fg: null, bg: null } };
  if (tagOf(v) !== T_TUPLE) return none;
  let items = v.items;
  // `>>~ pos > …` wraps the dense tuple in a tuple of one.
  if (items.length === 1 && tagOf(items[0]) === T_TUPLE) return extractPos(items[0]);
  const int = i => (isInt(items[i]) ? Number(typeof items[i] === 'bigint' ? BigInt.asIntN(32, items[i]) : items[i]) : null);
  const u16 = n => ((n % 65536) + 65536) % 65536;
  const u8 = n => ((n % 256) + 256) % 256;
  const row = int(0), col = int(1), bks = int(2) ?? 0, fg = int(3), bg = int(4);
  return {
    at: row !== null && col !== null ? [u16(row), u16(col)] : null,
    style: { bold: (bks & 1) !== 0, italic: (bks & 2) !== 0, underline: (bks & 4) !== 0,
      fg: fg === null ? null : u8(fg), bg: bg === null ? null : u8(bg) },
  };
}

/** The bytes crossterm writes for a `>>~` (zymbol-host's NativeTerminal::print_at). */
export function ansiPrintAt(at, style, text) {
  let s = '';
  if (at) s += `\x1b[${((at[0] - 1) & 0xFFFF) + 1};${((at[1] - 1) & 0xFFFF) + 1}H`;
  if (style.bold) s += '\x1b[1m';
  if (style.italic) s += '\x1b[3m';
  if (style.underline) s += '\x1b[4m';
  if (style.fg !== null) s += `\x1b[38;5;${style.fg}m`;
  if (style.bg !== null) s += `\x1b[48;5;${style.bg}m`;
  s += text;
  if (style.bold || style.italic || style.underline || style.fg !== null || style.bg !== null) s += '\x1b[0m';
  return s;
}

/**
 * What a program run through a pipe has for a terminal — `zymbol run … | cat`:
 * the escape sequences go into the output, the size is 80×24, and there is no
 * raw mode. A host with a screen (the playground) gives its own as
 * `host.terminal`, with the same methods.
 */
function pipeTerminal(host) {
  return {
    clear() { host.write('\x1b[2J\x1b[1;1H'); },
    size() { return [80, 24]; },
    readKey(blocking) {
      if (!blocking) return 0;   // and no modifiers: `mods` is absent
      const e = generic('No such device or address (os error 6)');
      e.abort = true;
      return e;
    },
    printAt(at, style, text) { host.write(ansiPrintAt(at, style, text)); },
    enterTui() { return 'failed to enable raw mode: not a terminal'; },
    setCaret() {},
    exitTui() {},
    release() {},
  };
}

function holdsFunction(v) {
  switch (tagOf(v)) {
    case T_FUNC: case T_CLOSURE: return true;
    case T_ARRAY: case T_TUPLE: return v.items.some(holdsFunction);
    case T_DICT: return [...v.map.values()].some(holdsFunction);
  }
  return false;
}

/** The words a value becomes inside `<\ … \>`: a collection's elements, at any depth. */
function shellWords(v, out) {
  switch (tagOf(v)) {
    case T_ARRAY: case T_TUPLE: for (const x of v.items) shellWords(x, out); return;
    case T_DICT: for (const x of v.map.values()) shellWords(x, out); return;
  }
  out.push(repr(v));
}

/** zymbol_common::shell::exit_failure_message; a null code is a signal. */
function exitFailureMessage(code, said) {
  const head = code === null ? 'terminated by a signal' : `exit ${code}`;
  said = said.replace(/[\n\r]+$/, '');
  return said ? `${head}: ${said}` : head;
}

/** zymbol_common::shell::quote_word, for a POSIX shell. */
function quoteWord(text) {
  if (text !== '' && /^[A-Za-z0-9_./:@%+,-]+$/.test(text)) return text;
  return `'${text.replace(/'/g, "'\\''")}'`;
}

// ── The machine ──────────────────────────────────────────────────────────────

const DONE = 'done', INPUT = 'input', YIELD = 'yield', SLEEP = 'sleep', KEY = 'key', AWAIT = 'await';

export class Machine {
  /**
   * @param program  what loadProgram() returns
   * @param host     { write(text), readLine() → string | '' (EOF) | undefined (not yet),
   *                   inputHint(hint), entropy() → BigInt, sleep(ms) → true if it slept, false to wait }
   */
  constructor(program, host) {
    this.p = program;
    this.host = host;
    this.R = new Array(1 << 12).fill(UNIT);
    this.sp = 0;
    this.frames = [];
    this.globals = [];
    this.mode = ASCII_BASE;
    this.inFlight = null;
    this.pendingWb = null;
    this.detached = null;
    /** The place `DetachAt` emptied, as holder and key, and the register with its value. */
    this.detachedAt = null;
    this.destroyedGlobals = new Map();
    this.exitCode = undefined;
    this.cliArgs = [];
    this.count = { steps: 0, calls: 0, copied: 0 };
    this.out = [];
    this.waiting = null;
    this.sliceSteps = Infinity;
    this.sliceEnd = Infinity;
    this.rng = null;
    this.destroyed = new Set();   // absolute register slots `\` ended (destroyed_slots)
    this.sleepMs = 0;
    this.tuiOpen = 0;
    this.tuiCaptured = 0;
    this.awaiting = null;
    this.std = null;
  }

  /** The terminal the host gives, or the one a pipe gives (no host terminal at all). */
  term() { return this.host.terminal ?? (this.pipe ??= pipeTerminal(this.host)); }

  /** The run is over, however it ended: give the terminal back (`Terminal::release`). */
  release() {
    if (this.tuiOpen > 0) { this.tuiOpen = 0; this.tuiCaptured = 0; this.host.terminal?.release?.(); }
  }

  /** Rust's `forget_destroyed_from`: a new frame reuses the slots from `base` up. */
  forgetDestroyedFrom(base) {
    if (this.destroyed.size > 0) for (const s of this.destroyed) if (s >= base) this.destroyed.delete(s);
  }

  // ── Driver ────────────────────────────────────────────────────────────────

  /** Run from the start. Returns { status: 'done' | 'input' | 'yield' }; throws a located VmErr. */
  start() {
    const p = this.p;
    this.globals = p.globals.map(globalValue);
    this.grow(p.main.nregs);
    this.frames.push(frameOf(0, -1, p.main, 0, null));
    return this.resume();
  }

  /** Go on: with the line a waiting `<<` asked for, or after a time slice. */
  resume(line) {
    try {
      if (this.awaiting) {
        // What a native that answered later settled to: a value, or a VmErr to raise.
        const a = this.awaiting;
        this.awaiting = null;
        if (line instanceof VmErr) {
          const top = this.frames[this.frames.length - 1];
          if (line.at === undefined) line.at = [top.ip - 1, top.ci];
          if (!this.raise(line, kindOf(line))) throw line;
        } else {
          put(this.R, a.abs, line);
        }
      }
      if (this.waiting !== null) {
        if (line === undefined) return { status: INPUT };
        const w = this.waiting;
        this.waiting = null;
        let taken;
        try { taken = this.takeLine(w, line); }
        catch (e) {
          // End of input, raised by the `<<` that was waiting: a `!?` around it
          // meets it as it meets any other error.
          if (!(e instanceof VmErr)) throw e;
          const top = this.frames[this.frames.length - 1];
          if (e.at === undefined) e.at = [top.ip - 1, top.ci];
          if (!this.raise(e, kindOf(e))) throw e;
          taken = true;
        }
        if (!taken) { this.flush(); return { status: INPUT }; }
      }
      this.sliceEnd = this.count.steps + this.sliceSteps;
      const r = this.exec();
      this.flush();
      if (r === SLEEP) return { status: SLEEP, ms: this.sleepMs };
      if (r === AWAIT) return { status: AWAIT, promise: this.awaiting.promise };
      if (r === DONE) this.release();
      return { status: r === YIELD || r === INPUT || r === KEY ? r : DONE };
    } catch (e) {
      this.flush();
      this.release();
      if (e instanceof VmErr) throw this.locate(e);
      throw e;
    }
  }

  flush() {
    if (this.out.length > 0) { this.host.write(this.out.join('')); this.out.length = 0; }
  }

  // ── Registers ─────────────────────────────────────────────────────────────

  /** Rust's `grow_regs`: the frame's registers, all Unit. Slots past `sp` already are. */
  grow(len) {
    const R = this.R;
    while (R.length < len) R.push(UNIT);
    this.sp = len;
  }

  /** Rust's `truncate_regs`: the registers from `len` up let go of what they hold. */
  truncate(len) {
    const R = this.R;
    for (let i = len; i < this.sp; i++) {
      const v = R[i];
      if (v !== UNIT) { R[i] = UNIT; release(v); }
    }
    this.sp = len;
  }

  /** `make_mut` on the collection at holder[key]: copied if anything else holds it. */
  mutAt(holder, key) {
    const c = slotGet(holder, key);
    if (c.rc === 1) return c;
    this.count.copied += sizeOf(c);
    const copy = cloneColl(c);
    c.rc--;
    slotSet(holder, key, copy);
    return copy;
  }

  numeralRepr(v) {
    return this.mode === ASCII_BASE ? repr(v) : displayIn(v, this.mode);
  }

  // ── Errors ────────────────────────────────────────────────────────────────

  /** Rust's `raise_kind!`: carry the error to the nearest armed handler. */
  raise(e, kind) {
    const R = this.R, frames = this.frames;
    // Raised where no line was written, inside a function an instruction called: that instruction's.
    if (e.at !== undefined && this.lineAt(e.at[1], e.at[0]) === 0) {
      for (let i = frames.length - 2; i >= 0; i--)
        if (frames[i].work !== null) { e.at = [frames[i].ip, frames[i].ci]; break; }
    }
    // An edit of an element that failed: its place gets it back, as it was.
    if (this.detachedAt !== null) {
      const [[holder, key], abs] = this.detachedAt;
      this.detachedAt = null;
      slotSet(holder, key, retain(R[abs]));
    }
    if (this.detached !== null) {
      const [g, abs] = this.detached;
      this.detached = null;
      const old = this.globals[g];
      this.globals[g] = retain(R[abs]);
      release(old);
    }
    let target = -1;
    for (let i = frames.length - 1; i >= 0; i--) if (frames[i].catchIp !== NONE) { target = i; break; }
    if (target >= 0) {
      while (frames.length - 1 > target) {
        const callee = frames.pop();
        const cb = callee.base;
        if (callee.wb !== null) {
          const callerBase = frames[frames.length - 1].base;
          for (const [pi, cr] of callee.wb) {
            const v = R[cb + pi];
            R[cb + pi] = UNIT;
            const old = R[callerBase + cr]; R[callerBase + cr] = v; release(old);
          }
        }
        if (callee.work !== null) this.dropWork(callee);
        this.truncate(cb);
      }
      const f = frames[frames.length - 1];
      if (f.work !== null) this.dropWork(f);
      const c = f.catchIp;
      f.catchIp = NONE;
      this.inFlight = { tag: 0, err: e, kind, origin: e.at };
      f.ip = c;
      return true;
    }
    return false;
  }

  lineAt(chunkIdx, ip) {
    const c = chunkIdx < 0 ? this.p.main : this.p.functions[chunkIdx];
    return c?.src[ip]?.line ?? 0;
  }

  /** Rust's `locate`: the file and line of the instruction that raised. */
  locate(e) {
    if (e.file !== undefined || e.at === undefined) return e;
    const [ip, ci] = e.at;
    const p = this.p;
    const chunk = ci < 0 ? p.main : p.functions[ci];
    let pos = chunk?.src[ip];
    if (pos === undefined) return e;
    if (pos.line === 0) {
      for (let i = this.frames.length - 2; i >= 0; i--) {
        const f = this.frames[i];
        const at = f.work !== null ? f.ip : f.ip - 1;   // an instruction that calls back is returned to
        if (at < 0) continue;
        const c = f.ci < 0 ? p.main : p.functions[f.ci];
        const q = c.src[at];
        if (q && q.line > 0) { pos = q; break; }
      }
    }
    if (pos.line === 0) return e;
    const file = p.files[pos.file];
    if (!file) return e;
    e.file = file;
    e.line = pos.line;
    return e;
  }

  // ── Input ─────────────────────────────────────────────────────────────────

  /** A line for a waiting `<<`: the value written, or false if it must ask again. */
  takeLine(w, line) {
    if (line === '') throw generic(`end of input while waiting for ${describeInputKind(w.kind)}`);
    const r = validateInput(line.trim(), w.kind);
    if (r.ok) {
      const R = this.R, old = R[w.abs];
      R[w.abs] = r.value;
      release(old);
      return true;
    }
    this.flush();
    this.host.inputHint(r.hint);
    return this.askLine(w);
  }

  /** Ask the host for a line: taken now if it has one, else the machine waits. */
  askLine(w) {
    const prompt = w.promptReg >= 0 ? this.numeralRepr(this.R[w.base + w.promptReg]) : null;
    if (prompt !== null) this.out.push(prompt);
    this.flush();
    const line = this.host.readLine();
    if (line === undefined) { this.waiting = w; return false; }
    return this.takeLine(w, line);
  }

  // ── Calls from inside an instruction ──────────────────────────────────────

  /** Rust's `enter_callable`: push the frame of a call whose arguments are moved in. */
  enterCallable(fi, ups, args, dst) {
    const fn = this.p.functions[fi];
    if (fn === undefined) throw undefinedFunction(fi);
    if (args.length !== fn.nparams) {
      for (const a of args) release(a);
      throw generic(`lambda expects ${fn.nparams} arguments, got ${args.length}`);
    }
    if (this.frames.length > MAX_ACTIVE_CALLS) { for (const a of args) release(a); throw generic(DEPTH_MESSAGE); }
    const nb = this.sp;
    this.grow(nb + fn.nregs);
    const R = this.R;
    for (let i = 0; i < args.length; i++) R[nb + i] = args[i];
    if (ups !== null) {
      for (let i = 0; i < ups.length; i++) {
        const slot = fn.nparams + i;
        if (slot < fn.nregs) R[nb + slot] = retain(ups[i]);
      }
    }
    this.forgetDestroyedFrom(nb);
    this.count.calls++;
    const f = frameOf(nb, fi, fn, dst, null);
    this.frames.push(f);
    return f;
  }

  /**
   * One step of an instruction that calls a function many times: `$^` with a
   * comparator, and `$/` fused with `$>`, `$|` or `$<`.
   *
   * Rust runs the function on a nested loop (`call_callable`). Here nothing can
   * be nested, because a machine that waits — for a line, a key, a time slice —
   * waits by returning to the page, and it cannot return from the middle of a
   * JavaScript call (GAP-VMJS-001). So the function runs on the machine's own
   * frames and returns to the same instruction, which finds in `frame.work` how
   * far it had got and the answer in a register of its own, past the frame's.
   *
   * Returns the frame to run, or null when the instruction is done.
   */
  callBack(frame, ins, ip) {
    const R = this.R, base = frame.base;
    let w = frame.work;
    if (w === null) {
      w = ins.op === 99 ? this.sortWork(ins, base) : this.splitWork(ins, base);
      if (w === null) return null;
      retain(w.fn);
      w.slot = this.sp;
      this.grow(this.sp + 1);
      frame.work = w;
    } else {
      this.count.steps--;   // one instruction, however many times it is returned to
      const answer = R[w.slot];
      R[w.slot] = UNIT;
      w.take(answer);
    }
    const args = w.next();
    if (args === null) {
      frame.work = null;
      this.truncate(w.slot);
      release(w.fn);
      put(R, base + ins.a, w.result());
      return null;
    }
    frame.ip = ip - 1;
    return this.enterCallable(w.fn.idx, tagOf(w.fn) === T_CLOSURE ? w.fn.ups : null, args, w.slot - base);
  }

  /** The instruction a frame was in the middle of will not go on: an error went past it. */
  dropWork(frame) {
    const w = frame.work;
    frame.work = null;
    this.truncate(w.slot);
    release(w.fn);
    w.drop();
  }

  /** `$^`: sorted at once when there is nothing to ask, else the work of asking. */
  sortWork(ins, base) {
    const R = this.R, src = R[base + ins.b];
    if (tagOf(src) !== T_ARRAY) throw typeMsg(`sort requires an array, got ${typeLabel(src)}`);
    const items = cloneItems(src.items);
    if (ins.d === 65535) {
      const unordered = naturalUnordered(items);
      if (unordered) {
        for (const v of items) release(v);
        throw typeMsg(`${ins.c ? '$^+' : '$^-'} cannot order ${typeName(unordered[0])} and ${typeName(unordered[1])}\nhelp: give the order with a comparator: $^ (a, b -> …)`);
      }
      items.sort(naturalCmp);   // stable, as Rust's sort_by is
      if (!ins.c) items.reverse();
    } else if (items.length > 1) {
      const fn = R[base + ins.d], t = tagOf(fn);
      if (t === T_FUNC || t === T_CLOSURE) return new SortWork(fn, items);
      for (const v of items) release(v);
      throw typeError('Function', typeName(fn));
    }
    put(R, base + ins.a, new ZArray(items));
    return null;
  }

  /** `$/` with `$>` (96), `$|` (97) or `$<` (98): the split first, then the function. */
  splitWork(ins, base) {
    const R = this.R, reduce = ins.op === 98;
    const fn = R[base + (reduce ? ins.e : ins.d)], t = tagOf(fn);
    const parts = splitParts(R[base + ins.b], R[base + ins.c]);
    if (t !== T_FUNC && t !== T_CLOSURE) throw typeMsg(`${ins.op === 96 ? 'map' : ins.op === 97 ? 'filter' : 'reduce'} requires lambda function`);
    return new SplitWork(ins.op, fn, parts, reduce ? retain(R[base + ins.d]) : UNIT);
  }

  // ── The dispatch loop ─────────────────────────────────────────────────────

  /**
   * Rust's `exec`: run from the frame on top. Returns DONE when the program ends, INPUT when a `<<`
   * waits for the host, YIELD at the end of a time slice.
   */
  exec() {
    const p = this.p, R = this.R, count = this.count, strings = p.strings, frames = this.frames;
    let frame = frames[frames.length - 1];
    let base = frame.base, ip = frame.ip, ci = frame.ci, code = frame.chunk.code;

    for (;;) {
      if (ip >= code.length) {
        // Fell off the end of a chunk: an implicit return of Unit.
        if (frames.length === 1) return DONE;
        const f = frames[frames.length - 1];
        const wbv = f.wb !== null ? f.wb.map(([pi, cr]) => [cr, retain(R[base + pi])]) : null;
        frames.pop();
        this.truncate(base);
        frame = frames[frames.length - 1];
        base = frame.base; ip = frame.ip; ci = frame.ci; code = frame.chunk.code;
        put(R, base + f.ret, UNIT);
        if (wbv !== null) for (const [cr, v] of wbv) put(R, base + cr, v);
        continue;
      }
      if (count.steps >= this.sliceEnd) { frame.ip = ip; return YIELD; }

      const ins = code[ip];
      ip++;
      count.steps++;
      try {
        switch (ins.op) {
          // ── Literals ────────────────────────────────────────────────────
          case 0: // LoadInt
            put(R, base + ins.a, ins.b); break;
          case 1: // LoadFloat
            put(R, base + ins.a, new ZFloat(ins.b)); break;
          case 2: // LoadBool
            put(R, base + ins.a, ins.b); break;
          case 3: // LoadStr
            put(R, base + ins.a, strings[ins.b]); break;
          case 4: // LoadChar
            put(R, base + ins.a, mkChar(ins.b)); break;
          case 5: // LoadUnit
            put(R, base + ins.a, UNIT); break;
          case 6: { // MakeFunc
            const fn = p.functions[ins.b];
            put(R, base + ins.a, new ZFunc(ins.b, fn ? fn.nparams : 0)); break;
          }
          case 7: { // MakeLambda
            const fn = p.functions[ins.b];
            put(R, base + ins.a, new ZClosure(ins.b, fn ? fn.nparams : 0, [])); break;
          }
          case 8: { // MakeClosure
            const fn = p.functions[ins.b];
            const ups = ins.c.map(r => retain(R[base + r]));
            put(R, base + ins.a, new ZClosure(ins.b, fn ? fn.nparams : 0, ups)); break;
          }

          // ── Register moves ──────────────────────────────────────────────
          case 9: // CopyReg
            put(R, base + ins.a, retain(R[base + ins.b])); break;
          case 10: { // MoveReg
            const v = R[base + ins.b];
            R[base + ins.b] = UNIT;
            put(R, base + ins.a, v); break;
          }

          // ── Integer arithmetic, with the Float fallback ─────────────────
          case 11: { // AddInt
            const x = R[base + ins.b], y = R[base + ins.c];
            if (typeof x === 'number' && typeof y === 'number') {
              const r = x + y;
              put(R, base + ins.a, outOfDouble(r) ? wide(addInt, x, '+', y) : r);
            } else if (isInt(x) && isInt(y)) put(R, base + ins.a, wide(addInt, x, '+', y));
            else if (isFloat(x) || isFloat(y)) put(R, base + ins.a, new ZFloat(rf2(x, y, '+', 0) + rf2b));
            else throw typeMsg(arithTypeError('+', x, y));
            break;
          }
          case 12: { // SubInt
            const x = R[base + ins.b], y = R[base + ins.c];
            if (typeof x === 'number' && typeof y === 'number') {
              const r = x - y;
              put(R, base + ins.a, outOfDouble(r) ? wide(subInt, x, '-', y) : r + 0);
            } else if (isInt(x) && isInt(y)) put(R, base + ins.a, wide(subInt, x, '-', y));
            else if (isFloat(x) || isFloat(y)) put(R, base + ins.a, new ZFloat(rf2(x, y, '-', 0) - rf2b));
            else throw typeMsg(arithTypeError('-', x, y));
            break;
          }
          case 13: { // MulInt
            const x = R[base + ins.b], y = R[base + ins.c];
            if (typeof x === 'number' && typeof y === 'number') {
              const r = x * y;
              put(R, base + ins.a, outOfDouble(r) ? wide(mulInt, x, '*', y) : r + 0);
            } else if (isInt(x) && isInt(y)) put(R, base + ins.a, wide(mulInt, x, '*', y));
            else if (isFloat(x) || isFloat(y)) put(R, base + ins.a, new ZFloat(rf2(x, y, '*', 0) * rf2b));
            else throw typeMsg(arithTypeError('*', x, y));
            break;
          }
          case 14: { // DivInt — `/!`: two Ints and nothing else (D-02, D-11)
            const x = R[base + ins.b], y = R[base + ins.c];
            if (typeof x === 'number' && typeof y === 'number' && y !== 0) { put(R, base + ins.a, (x - x % y) / y + 0); break; }
            if (!isInt(x) || !isInt(y)) throw typeMsg(arithTypeError('/!', x, y));
            if (y === 0) throw divZero();
            put(R, base + ins.a, intDiv(x, y)); break;
          }
          case 15: { // ModInt
            const x = R[base + ins.b], y = R[base + ins.c];
            if (typeof x === 'number' && typeof y === 'number' && y !== 0) { put(R, base + ins.a, x % y + 0); break; }
            if (isFloat(x) || isFloat(y)) {
              const a = rf2(x, y, '%', 0);
              if (rf2b === 0) throw modZero();
              put(R, base + ins.a, new ZFloat(a % rf2b)); break;
            }
            if (!isInt(x) || !isInt(y)) throw typeMsg(arithTypeError('%', x, y));
            if (y === 0) throw modZero();
            put(R, base + ins.a, remInt(x, y)); break;
          }
          case 16: { // PowInt
            const x = R[base + ins.b], y = R[base + ins.c];
            if (isFloat(x) || isFloat(y)) { const a = rf2(x, y, '^', 0); put(R, base + ins.a, new ZFloat(powf(a, rf2b))); break; }
            if (!isInt(x) || !isInt(y)) throw typeMsg(arithTypeError('^', x, y));
            if (y < 0) { put(R, base + ins.a, new ZFloat(powf(Number(x), Number(y)))); break; }
            put(R, base + ins.a, wide(powInt, x, '^', y)); break;
          }
          case 17: { // NegInt
            const x = R[base + ins.b];
            if (isFloat(x)) put(R, base + ins.a, new ZFloat(-x.v));
            else if (isInt(x)) put(R, base + ins.a, negInt(x));
            else throw typeMsg(`negation requires numeric operand, got ${typeName(x)}`);
            break;
          }
          case 18: case 19: case 20: { // AddIntImm SubIntImm MulIntImm
            const x = R[base + ins.b], imm = ins.c;
            const op = ins.op === 18 ? '+' : ins.op === 19 ? '-' : '*';
            if (isFloat(x)) {
              const v = x.v;
              put(R, base + ins.a, new ZFloat(op === '+' ? v + imm : op === '-' ? v - imm : v * imm));
            } else if (typeof x === 'number') {
              const r = op === '+' ? x + imm : op === '-' ? x - imm : x * imm;
              put(R, base + ins.a, outOfDouble(r) ? wide(IMM_OP[ins.op - 18], x, op, imm) : r + 0);
            } else if (isInt(x)) put(R, base + ins.a, wide(IMM_OP[ins.op - 18], x, op, imm));
            else throw typeMsg(arithTypeError(op, x, imm));
            break;
          }
          case 21: case 22: { // CmpEqImm CmpNeImm
            const x = R[base + ins.b];
            const eq = typeof x === 'number' ? x === ins.c : isFloat(x) ? x.v === ins.c : null;
            put(R, base + ins.a, ins.op === 21 ? eq === true : eq !== true); break;
          }
          case 23: case 24: case 25: case 26: { // CmpLtImm CmpLeImm CmpGtImm CmpGeImm
            const x = R[base + ins.b], imm = ins.c;
            const op = ins.op === 23 ? '<' : ins.op === 24 ? '<=' : ins.op === 25 ? '>' : '>=';
            let r;
            if (typeof x === 'number') r = x < imm ? -1 : x > imm ? 1 : 0;
            else { r = cmpOrder(x, imm, asciiDigits); if (r === null) throw cmpOrderError(x, imm, op); }
            put(R, base + ins.a, ordTest(ins.op - 23, r)); break;
          }

          // ── Float arithmetic ────────────────────────────────────────────
          case 27: { const a = rf2(R[base + ins.b], R[base + ins.c], '+'); put(R, base + ins.a, new ZFloat(a + rf2b)); break; } // AddFloat
          case 28: { const a = rf2(R[base + ins.b], R[base + ins.c], '-'); put(R, base + ins.a, new ZFloat(a - rf2b)); break; } // SubFloat
          case 29: { const a = rf2(R[base + ins.b], R[base + ins.c], '*'); put(R, base + ins.a, new ZFloat(a * rf2b)); break; } // MulFloat
          case 30: { // DivFloat
            const x = R[base + ins.b], y = R[base + ins.c];
            const a = rf2(x, y, '/');   // a Float whatever they are (D-01)
            if (rf2b === 0) throw divZero();
            if ((typeof x === 'bigint' || typeof y === 'bigint') && isInt(x) && isInt(y)) { put(R, base + ins.a, new ZFloat(divInt(x, y))); break; }
            put(R, base + ins.a, new ZFloat(a / rf2b)); break;
          }
          case 31: { const a = rf2(R[base + ins.b], R[base + ins.c], '^'); put(R, base + ins.a, new ZFloat(powf(a, rf2b))); break; } // PowFloat
          case 32: { // NegFloat
            const x = R[base + ins.b];
            if (isFloat(x)) put(R, base + ins.a, new ZFloat(-x.v));
            else if (isInt(x)) put(R, base + ins.a, new ZFloat(-Number(x)));
            else throw typeMsg(`negation requires numeric operand, got ${typeName(x)}`);
            break;
          }

          // ── Conversions ─────────────────────────────────────────────────
          case 33: { // IntToFloat
            const x = R[base + ins.b];
            if (isInt(x)) put(R, base + ins.a, new ZFloat(Number(x)));
            else if (isFloat(x)) put(R, base + ins.a, new ZFloat(x.v));
            else throw typeMsg(castRefusal('##.', x));
            break;
          }
          case 34: { // FloatToIntRound
            const x = R[base + ins.b];
            if (isFloat(x)) { const n = intFromFloat(roundHalfAway(x.v)); if (n === null) throw castOverflow('###'); put(R, base + ins.a, n); }
            else if (isInt(x)) put(R, base + ins.a, x);
            else throw typeMsg(castRefusal('###', x));
            break;
          }
          case 35: { // FloatToIntTrunc
            const x = R[base + ins.b];
            if (isFloat(x)) { const n = intFromFloat(Math.trunc(x.v)); if (n === null) throw castOverflow('##!'); put(R, base + ins.a, n); }
            else if (isInt(x)) put(R, base + ins.a, x);
            // `##!` does not take a Char: its code is `#|c|` (D-25).
            else if (tagOf(x) === T_CHAR) throw typeMsg("##! requires a numeric value, got Char: a character's code is #|c|");
            else throw typeMsg(castRefusal('##!', x));
            break;
          }
          case 36: { // IntToChar — retired with `##'` (D-24), never emitted
            throw typeMsg('IntToChar is retired: a code becomes its character with |n|');
          }

          // ── Strings ─────────────────────────────────────────────────────
          case 37: // ConcatStr
            put(R, base + ins.a, textGrow(this.numeralRepr(R[base + ins.b]), this.numeralRepr(R[base + ins.c]))); break;
          case 38: { // ConcatBuild
            const dst = ins.a, br = ins.b, items = ins.c;
            const bv = R[base + br];
            if (dst === br && tagOf(bv) === T_ARRAY) {
              const add = items.map(r => retain(R[base + r]));
              this.mutAt(R, base + dst).items.push(...add);
              break;
            }
            let result;
            switch (tagOf(bv)) {
              case T_ARRAY: {
                const arr = cloneItems(bv.items);
                for (const r of items) arr.push(retain(R[base + r]));
                result = new ZArray(arr); break;
              }
              case T_STR: {
                let s = this.numeralRepr(bv);
                for (const r of items) s = textGrow(s, this.numeralRepr(R[base + r]));
                result = s; break;
              }
              default: throw typeMsg(`$++ requires a string or array as base, got ${typeLabel(bv)}`);
            }
            put(R, base + dst, result); break;
          }
          case 39: { // StrLen
            const x = R[base + ins.b];
            if (typeof x === 'string') put(R, base + ins.a, textLen(x));
            else if (tagOf(x) === T_ARRAY) put(R, base + ins.a, x.items.length);
            else throw typeMsg(`cannot get length of ${typeLabel(x)} - only arrays, tuples, and strings have length`);
            break;
          }
          case 40: { // StrRepeat
            const sv = R[base + ins.b], nv = R[base + ins.c];
            let s;
            if (typeof sv === 'string') s = sv;
            else if (tagOf(sv) === T_CHAR) s = String.fromCodePoint(sv.cp);
            else throw typeMsg(`$* requires a string or char, got ${typeLabel(sv)}`);
            if (!isInt(nv)) throw typeMsg(`$* repetition count must be an integer, got ${typeLabel(nv)}`);
            if (nv < 0) throw indexMsg(`$* repetition count must be non-negative, got ${nv}`);
            put(R, base + ins.a, s.repeat(Number(nv))); break;
          }
          case 41: { // StrSplit
            const sv = R[base + ins.b], sep = R[base + ins.c];
            if (typeof sv !== 'string') throw typeMsg(`$/ requires a string on the left, got ${typeLabel(sv)}`);
            let parts;
            if (tagOf(sep) === T_CHAR) parts = sv.split(String.fromCodePoint(sep.cp));
            else if (typeof sep === 'string') {
              if (sep === '') throw indexMsg('$/ delimiter must not be empty');
              parts = sv.split(sep);
            } else throw typeMsg(`$/ delimiter must be a char or string, got ${typeLabel(sep)}`);
            put(R, base + ins.a, new ZArray(parts)); break;
          }
          case 44: { // IterOver
            const x = R[base + ins.b], t = tagOf(x);
            if (t !== T_STR && t !== T_ARRAY && t !== T_TUPLE && t !== T_DICT)
              throw typeMsg(`can only iterate over ranges, arrays, strings, tuples and dictionaries, got ${typeLabel(x)}`);
            put(R, base + ins.a, retain(x)); break;
          }
          // The cursor is a UTF-16 offset of a text here, a byte offset in Rust, and for
          // a dictionary the walk of its Map, a slot in Rust: no program can see it.
          case 45: { // IterNext
            const x = R[base + ins.b], at = R[base + ins.c];
            let v;
            if (typeof x === 'string') {
              if (at >= x.length) throw plainMsg(PAST_THE_END);
              const c = x.codePointAt(at);
              R[base + ins.c] = at + (c > 0xFFFF ? 2 : 1);
              v = mkChar(c);
            } else if (x.t === T_DICT) {
              const walk = at === 0 ? (R[base + ins.c] = new KeyWalk(x)) : at;
              const key = walk.next();
              if (key === undefined) throw plainMsg(PAST_THE_END);
              v = key;
            } else {
              if (at >= x.items.length) throw plainMsg(PAST_THE_END);
              v = retain(x.items[at]);
              R[base + ins.c] = at + 1;
            }
            put(R, base + ins.a, v); break;
          }
          case 51: { // BuildStr
            let s = '';
            for (const part of ins.b) s += part < 0 ? strings[~part] : this.numeralRepr(R[base + part]);
            put(R, base + ins.a, s); break;
          }

          // ── Comparison ──────────────────────────────────────────────────
          case 52: put(R, base + ins.a, cmpDirect(R[base + ins.b], R[base + ins.c]) === 0); break; // CmpEq
          case 53: put(R, base + ins.a, cmpDirect(R[base + ins.b], R[base + ins.c]) !== 0); break; // CmpNe
          case 54: case 55: case 56: case 57: { // CmpLt CmpLe CmpGt CmpGe
            const x = R[base + ins.b], y = R[base + ins.c];
            let r;
            if (typeof x === 'number' && typeof y === 'number') r = x < y ? -1 : x > y ? 1 : 0;
            else {
              r = cmpOrder(x, y, asciiDigits);
              if (r === null) throw cmpOrderError(x, y, ins.op === 54 ? '<' : ins.op === 55 ? '<=' : ins.op === 56 ? '>' : '>=');
            }
            put(R, base + ins.a, ordTest(ins.op - 54, r)); break;
          }

          // ── Logical ─────────────────────────────────────────────────────
          case 58: case 59: { // And Or
            const x = R[base + ins.b], y = R[base + ins.c];
            const op = ins.op === 58 ? 'AND' : 'OR';
            if (typeof x !== 'boolean' || typeof y !== 'boolean')
              throw typeMsg(logicalTypeError(op, typeof x === 'boolean' ? y : x));
            put(R, base + ins.a, ins.op === 58 ? x && y : x || y); break;
          }
          case 60: { // Not
            const x = R[base + ins.b];
            if (typeof x !== 'boolean') throw typeMsg(`logical NOT requires boolean operand, got ${typeName(x)}`);
            put(R, base + ins.a, !x); break;
          }
          case 61: put(R, base + ins.a, isInt(R[base + ins.b])); break; // IsInt
          case 62: { // AsLoopCond
            const x = R[base + ins.b];
            if (typeof x !== 'boolean') throw typeMsg(`loop expects a count or a condition, got ${typeWord(x)}`);
            put(R, base + ins.a, x); break;
          }

          // ── Control flow ────────────────────────────────────────────────
          case 63: ip = ins.a; break; // Jump
          case 64: if (truthy(R[base + ins.a])) ip = ins.b; break; // JumpIf
          case 65: if (!truthy(R[base + ins.a])) ip = ins.b; break; // JumpIfNot
          case 66: { // JumpIfNotCond
            const x = R[base + ins.a];
            if (x === false) ip = ins.b;
            else if (x !== true) throw typeMsg(`a condition must be a Bool, got ${typeName(x)}`);
            break;
          }
          case 67: { // RangeStep
            const c = R[base + ins.a], e = R[base + ins.b], s = R[base + ins.c];
            if (!isInt(c) || !isInt(e) || !isInt(s))
              throw typeMsg(`range bounds must be integers, got ${typeLabel(c)} and ${typeLabel(e)}`);
            const up = R[base + ins.d] === true;
            // `null`: a step that leaves the integers has left the range too.
            const n = up ? addInt(c, s) : subInt(c, s);
            if (n !== null && (up ? n <= e : n >= e)) { R[base + ins.a] = n; ip = ins.e; }
            break;
          }
          case 68: { // IterStep
            const i = R[base + ins.a], n = R[base + ins.b];
            if (typeof i === 'number' && typeof n === 'number' && i + 1 <= n) { R[base + ins.a] = i + 1; ip = ins.c; }
            break;
          }

          // ── Functions ───────────────────────────────────────────────────
          case 69: { // Call
            const fi = ins.b, fn = p.functions[fi];
            if (fn === undefined) throw undefinedFunction(fi);
            if (frames.length > MAX_ACTIVE_CALLS) throw generic(DEPTH_MESSAGE);
            frame.ip = ip;
            const nb = this.sp;
            this.grow(nb + fn.nregs);
            const args = ins.c;
            for (let i = 0; i < args.length; i++) R[nb + i] = retain(R[base + args[i]]);
            let wb = null;
            if (this.pendingWb !== null) {
              wb = this.pendingWb; this.pendingWb = null;
              for (const [, cr] of wb) put(R, base + cr, UNIT);
            }
            this.forgetDestroyedFrom(nb);
            count.calls++;
            frame = frameOf(nb, fi, fn, ins.a, wb);
            frames.push(frame);
            base = nb; ip = 0; ci = fi; code = fn.code;
            break;
          }
          case 70: { // TailCall
            const fi = ins.a, fn = p.functions[fi];
            if (fn === undefined) throw undefinedFunction(fi);
            const staged = ins.b.map(r => { const v = R[base + r]; R[base + r] = UNIT; return v; });
            if (fn.nregs > this.sp - base) this.grow(base + fn.nregs);
            for (let i = base; i < base + fn.nregs; i++) put(R, i, UNIT);
            for (let i = 0; i < staged.length; i++) R[base + i] = staged[i];
            frame.ci = fi; frame.chunk = fn; frame.catchIp = NONE;
            ip = 0; ci = fi; code = fn.code;
            break;
          }
          case 71: { // Return
            const f = frames.pop();
            const wbv = f.wb !== null ? f.wb.map(([pi, cr]) => [cr, retain(R[base + pi])]) : null;
            const result = R[base + ins.a];
            R[base + ins.a] = UNIT;
            if (frames.length === 0) {
              if (tagOf(result) === T_ERROR) throw generic(result.s);
              this.exitCode = isInt(result) ? Number(typeof result === 'bigint' ? BigInt.asIntN(32, result) : result) : result === UNIT ? 0 : 1;
              release(result);
              return DONE;
            }
            this.truncate(base);
            frame = frames[frames.length - 1];
            base = frame.base; ip = frame.ip; ci = frame.ci; code = frame.chunk.code;
            put(R, base + f.ret, result);
            if (wbv !== null) for (const [cr, v] of wbv) put(R, base + cr, v);
            break;
          }
          case 72: { // CallDynamic
            const callable = R[base + ins.b], t = tagOf(callable);
            if (t !== T_FUNC && t !== T_CLOSURE) throw typeError('Function', typeName(callable));
            const fi = callable.idx, fn = p.functions[fi];
            if (fn === undefined) throw undefinedFunction(fi);
            const args = ins.c;
            if (args.length !== fn.nparams) throw generic(`lambda expects ${fn.nparams} arguments, got ${args.length}`);
            if (frames.length > MAX_ACTIVE_CALLS) throw generic(DEPTH_MESSAGE);
            frame.ip = ip;
            const nb = this.sp;
            this.grow(nb + fn.nregs);
            for (let i = 0; i < args.length; i++) R[nb + i] = retain(R[base + args[i]]);
            if (t === T_CLOSURE) {
              const ups = callable.ups;
              for (let i = 0; i < ups.length; i++) {
                const slot = fn.nparams + i;
                if (slot < fn.nregs) R[nb + slot] = retain(ups[i]);
              }
            }
            let wb = null;
            if (this.pendingWb !== null) {
              wb = this.pendingWb; this.pendingWb = null;
              for (const [, cr] of wb) put(R, base + cr, UNIT);
            }
            this.forgetDestroyedFrom(nb);
            count.calls++;
            frame = frameOf(nb, fi, fn, ins.a, wb);
            frames.push(frame);
            base = nb; ip = 0; ci = fi; code = fn.code;
            break;
          }
          case 73: { // CallBuiltin
            const args = ins.c.map(r => R[base + r]);
            const r = ins.b >= 200 ? (this.std ??= makeStdlib(this.host)).call(ins.b, args) : this.builtin(ins.b, args);
            // std/net answers later: the machine waits, and resume() puts the answer in.
            if (r !== null && typeof r === 'object' && typeof r.then === 'function') {
              frame.ip = ip;
              this.flush();
              this.awaiting = { abs: base + ins.a, promise: r };
              return AWAIT;
            }
            put(R, base + ins.a, r); break;
          }

          // ── Output ──────────────────────────────────────────────────────
          case 74: { // Print
            const v = R[base + ins.a], mode = this.mode;
            // Inside `>>|` on a terminal that draws it (D11): the text is the terminal's.
            if (this.tuiCaptured > 0) { this.term().write(this.numeralRepr(v)); break; }
            switch (typeof v) {
              case 'string': this.out.push(v); break;
              case 'number': case 'bigint': this.out.push(numeralInt(v, mode)); break;
              case 'boolean': this.out.push(numeralBool(v, mode)); break;
              default:
                if (v === UNIT) break;
                if (v.t === T_FLOAT) this.out.push(numeralFloat(v.v, mode));
                else if (v.t === T_CHAR) this.out.push(String.fromCodePoint(v.cp));
                else this.out.push(displayIn(v, mode));
            }
            if (this.out.length > 4096) this.flush();
            break;
          }
          case 75: if (this.tuiCaptured > 0) this.term().write('\n'); else this.out.push('\n'); break; // PrintNewline
          case 76: this.mode = ins.a; break;   // SetNumeralMode

          // ── Arrays ──────────────────────────────────────────────────────
          case 77: put(R, base + ins.a, new ZArray([])); break; // NewArray
          case 78: { // ArrayPush
            const val = retain(R[base + ins.b]);
            const target = R[base + ins.a];
            switch (tagOf(target)) {
              case T_ARRAY: case T_TUPLE: this.mutAt(R, base + ins.a).items.push(val); break;
              case T_STR: {
                if (typeof val === 'string') R[base + ins.a] = textGrow(target, val);
                else if (tagOf(val) === T_CHAR) R[base + ins.a] = textGrow(target, String.fromCodePoint(val.cp));
                else { const refusal = appendRefusal(target, val); release(val); throw typeMsg(refusal); }
                break;
              }
              default: { const refusal = appendRefusal(target, val); release(val); throw typeMsg(refusal); }
            }
            break;
          }
          case 79: // ArrayGet
            put(R, base + ins.a, retain(indexGet(R[base + ins.b], R[base + ins.c]))); break;
          case 81: // ArrayLen
            put(R, base + ins.a, vmLen(R[base + ins.b])); break;
          case 88: { // ArrayContains
            const coll = R[base + ins.b], elem = R[base + ins.c];
            let r;
            switch (tagOf(coll)) {
              case T_ARRAY: case T_TUPLE: r = coll.items.some(v => equals(v, elem)); break;
              case T_STR:
                if (tagOf(elem) === T_CHAR) r = coll.includes(String.fromCodePoint(elem.cp));
                else if (typeof elem === 'string') r = coll.includes(elem);
                else throw typeMsg(`string contains only supports char or string search, got ${typeLabel(elem)}`);
                break;
              case T_DICT:
                if (typeof elem !== 'string') throw typeMsg(`a dictionary is asked about a key, so \`$?\` needs a String, got ${typeLabel(elem)}`);
                r = coll.map.has(elem); break;
              default: throw typeMsg(`cannot search ${typeLabel(coll)} - only arrays, tuples, and strings support contains`);
            }
            put(R, base + ins.a, r); break;
          }

          // ── `$>`, `$|`, `$<` on the machine's own frames ────────────────
          case 92: { // HofItems
            const callable = R[base + ins.c], kind = ins.d;
            const t = tagOf(callable);
            const what = kind === 0 ? 'map' : kind === 1 ? 'filter' : 'reduce';
            if (t !== T_FUNC && t !== T_CLOSURE) throw typeMsg(`${what} requires lambda function`);
            if (kind === 2 && callable.arity !== 2)
              throw generic(`reduce lambda requires 2 parameters (accumulator, element), got ${callable.arity}`);
            const items = hofItems(R[base + ins.b]);
            if (items === null) throw typeMsg(`${what} requires array, tuple, string or dictionary, got ${typeLabel(R[base + ins.b])}`);
            put(R, base + ins.a, new ZArray(items)); break;
          }
          case 93: { // HofNext
            const kind = ins.a, itemsReg = ins.b, idxReg = ins.c, accReg = ins.d, outReg = ins.e, keepReg = ins.f, funcReg = ins.g;
            const idx = typeof R[base + idxReg] === 'number' ? R[base + idxReg] : 0;
            if (idx > 0) {
              if (kind === 0) {
                const out = R[base + outReg]; R[base + outReg] = UNIT;
                if (tagOf(R[base + accReg]) === T_ARRAY) this.mutAt(R, base + accReg).items.push(out);
                else release(out);
              } else if (kind === 1) {
                const keep = R[base + outReg];
                if (typeof keep !== 'boolean') throw typeMsg(`filter lambda must return boolean, got ${typeLabel(keep)}`);
                const elem = R[base + keepReg]; R[base + keepReg] = UNIT;
                if (keep && tagOf(R[base + accReg]) === T_ARRAY) this.mutAt(R, base + accReg).items.push(elem);
                else release(elem);
              }
            }
            const items = R[base + itemsReg];
            if (tagOf(items) !== T_ARRAY || idx >= items.items.length) break;   // past the last: on
            const own = this.mutAt(R, base + itemsReg);
            const elem = own.items[idx]; own.items[idx] = UNIT;
            put(R, base + idxReg, idx + 1);
            const fv = R[base + funcReg];
            const fi = fv.idx, ups = tagOf(fv) === T_CLOSURE ? fv.ups : null;
            frame.ip = ip - 1;   // the callee returns HERE, to gather and go on
            let f;
            if (kind === 0) f = this.enterCallable(fi, ups, [elem], outReg);
            else if (kind === 1) { put(R, base + keepReg, retain(elem)); f = this.enterCallable(fi, ups, [elem], outReg); }
            else { const acc = R[base + accReg]; R[base + accReg] = UNIT; f = this.enterCallable(fi, ups, [acc, elem], accReg); }
            frame = f; base = f.base; ip = 0; ci = fi; code = f.chunk.code;
            break;
          }
          case 94: { // HofRebuild
            const res = R[base + ins.c]; R[base + ins.c] = UNIT;
            let items;
            if (tagOf(res) === T_ARRAY) {
              if (res.rc === 1) { items = res.items; res.rc = 0; }
              else { items = cloneItems(res.items); release(res); }
            } else { items = []; release(res); }
            put(R, base + ins.a, hofRebuild(R[base + ins.b], items)); break;
          }
          case 99: case 96: case 97: case 98: { // ArraySort StrSplitMap StrSplitFilter StrSplitReduce
            const f = this.callBack(frame, ins, ip);
            if (f !== null) { frame = f; base = f.base; ip = 0; ci = f.ci; code = f.chunk.code; }
            break;
          }

          // ── Checks ──────────────────────────────────────────────────────
          case 100: { // DestructureCheck
            const v = R[base + ins.a], wantsTuple = ins.b;
            if (wantsTuple ? tagOf(v) !== T_TUPLE : tagOf(v) !== T_ARRAY)
              throw generic(wantsTuple ? `tuple pattern '( … )' requires a tuple, got ${typeLabel(v)}`
                : `array pattern '[ … ]' requires an array, got ${typeLabel(v)}`);
            break;
          }
          case 101: { // LoopStepCheck
            const v = R[base + ins.a];
            if (!isInt(v)) throw typeMsg(`step must be an integer, got ${typeLabel(v)}`);
            if (v <= 0) throw generic(`step must be positive, got ${v}`);
            break;
          }
          case 102: { // LoopBoundsCheck
            const a = R[base + ins.a], b = R[base + ins.b];
            if (!isInt(a) || !isInt(b))
              throw typeMsg(`range bounds must be integers, got ${typeLabel(a)} and ${typeLabel(b)}`);
            break;
          }
          case 103: { // CallableCheck
            const t = tagOf(R[base + ins.a]);
            if (t !== T_FUNC && t !== T_CLOSURE)
              throw typeMsg(ins.b ? 'pipe operator requires a callable function or lambda' : 'expression is not callable');
            break;
          }
          case 104: { // CallableCheckNamed
            const t = tagOf(R[base + ins.a]);
            if (t !== T_FUNC && t !== T_CLOSURE) throw typeMsg(`'${strings[ins.b]}' is not a function`);
            break;
          }
          case 105: { // NavRangeCheck
            const a = R[base + ins.a], b = R[base + ins.a + 1];
            if (!isInt(a)) throw typeMsg(`index must be an integer, got ${typeLabel(a)}`);
            if (!isInt(b)) throw typeMsg(`index must be an integer, got ${typeLabel(b)}`);
            if (a < 0 || b < 0) throw indexMsg('range indices in nav path must be positive integers');
            if (a < 1 || b < 1) throw indexMsg(`invalid nav range ${a}..${b} — indices are 1-based`);
            break;
          }
          case 106: { // NavStepCheck
            const coll = R[base + ins.a], idx = R[base + ins.b];
            if (tagOf(coll) === T_DICT && isInt(idx)) throw typeMsg(dictNotPositional('d[n>…]', firstKey(coll)));
            if (!isInt(idx) && typeof idx !== 'string')
              throw typeMsg(`a navigation step is a position (Int) or a dictionary key (String), got ${typeLabel(idx)}`);
            break;
          }
          case 118: { // RequireDict
            const v = R[base + ins.a];
            if (tagOf(v) !== T_DICT)
              throw generic(`the pattern #(…) requires a dictionary, got ${typeLabel(v)}\nhelp: #(key: name) = d unpacks a dictionary; use (a, b) for a tuple, [a, b] for an array`);
            break;
          }
          case 119: { // RequireBool
            const v = R[base + ins.a];
            if (typeof v !== 'boolean') throw typeMsg(logicalTypeError(ins.b ? 'AND' : 'OR', v));
            break;
          }

          // ── Strings: search, slice, edit ────────────────────────────────
          case 42: { // StrContains
            const s = R[base + ins.b], e = R[base + ins.c];
            if (typeof s !== 'string') throw typeMsg(`cannot search ${typeLabel(s)} - only arrays, tuples, and strings support contains`);
            let r;
            if (tagOf(e) === T_CHAR) r = s.includes(String.fromCodePoint(e.cp));
            else if (typeof e === 'string') r = s.includes(e);
            else throw typeMsg(`string contains only supports char or string search, got ${typeLabel(e)}`);
            put(R, base + ins.a, r); break;
          }
          case 43: { // StrSlice
            needRun(R[base + ins.b], 'd$[a..b]', unsliceable);
            const lo = intFor(R, base + ins.c, 'slice start'), hi = intFor(R, base + ins.c + 1, 'slice end');
            const s = R[base + ins.b];
            if (typeof s !== 'string') throw typeMsg(`cannot slice ${typeLabel(s)} - only arrays, tuples, named tuples, and strings support slice`);
            put(R, base + ins.a, strSlice(s, lo, hi)); break;
          }
          case 47: { // StrInsert
            const s = R[base + ins.b];
            if (typeof s !== 'string') throw typeError('String', typeName(s));
            const pos = Number(ri(R, base + ins.c));
            const t = R[base + ins.d];
            if (typeof t !== 'string') throw typeError('String', typeName(t));
            const at = cpOffset(s, Math.max(pos <= 0 ? 0 : pos - 1, 0));
            put(R, base + ins.a, s.slice(0, at) + t + s.slice(at)); break;
          }
          case 48: { // StrRemove
            const s = R[base + ins.b];
            if (typeof s !== 'string') throw typeError('String', typeName(s));
            const posRaw = Number(ri(R, base + ins.c));
            const pos = posRaw <= 0 ? 0 : posRaw - 1;
            const count = Math.max(Number(ri(R, base + ins.d)), 0);
            put(R, base + ins.a, s.slice(0, cpOffset(s, pos)) + s.slice(cpOffset(s, pos + count))); break;
          }

          // ── Collections: remove, insert, slice ──────────────────────────
          case 82: { // ArrayRemove
            const coll = R[base + ins.a], key = R[base + ins.b];
            if (tagOf(coll) === T_DICT && typeof key === 'string') {
              if (!coll.map.has(key)) throw keyMsg(missingKeyMsg(key, coll));
              const own = this.mutAt(R, base + ins.a);
              const v = own.map.get(key);
              own.remove(key);
              release(v);
              break;
            }
            const t = tagOf(coll);
            let len;
            if (t === T_ARRAY || t === T_TUPLE) len = coll.items.length;
            else if (t === T_STR) len = textLen(coll);
            else if (t === T_DICT) throw typeMsg(dictNotPositional('d$-[n]', firstKey(coll)));
            else throw typeMsg(`cannot remove from ${typeLabel(coll)} - only arrays, tuples, and strings support $-[i]`);
            const idx = intFor(R, base + ins.b, 'remove index');
            if (idx === 0) throw indexZero();
            const i = offsetOf(idx, len);
            if (i < 0 || i >= len)
              throw indexMsg(`index out of bounds: index ${idx} for ${t === T_ARRAY ? 'array' : t === T_TUPLE ? 'tuple' : 'string'} of length ${len}`);
            if (t === T_STR) R[base + ins.a] = textCut(textInfo(coll), i, i + 1);
            else { const own = this.mutAt(R, base + ins.a); release(own.items.splice(i, 1)[0]); }
            break;
          }

          // ── Destructuring the rest, and `\` ─────────────────────────────
          case 107: { // OutputSlotCheck
            const v = R[base + ins.a];
            if (!isInt(v) && !(ins.b && tagOf(v) === T_TUPLE)) throw typeMsg(`>>~ slot expects Int, got ${typeName(v)}`);
            break;
          }
          case 108: { // Pos
            const v = R[base + ins.b];
            if (!isInt(v) && !isFloat(v)) throw typeMsg(`unary plus requires numeric operand, got ${typeName(v)}`);
            put(R, base + ins.a, v); break;
          }
          case 109: { // DestroyLocal
            const abs = base + ins.a;
            if (this.destroyed.has(abs)) throw plainMsg(`use after destruction: variable '${strings[ins.b]}' was destroyed after its last use`);
            this.destroyed.add(abs);
            put(R, abs, UNIT); break;
          }
          case 110: // CheckAlive
            if (this.destroyed.size > 0 && this.destroyed.has(base + ins.a))
              throw plainMsg(`use after destruction: variable '${strings[ins.b]}' was destroyed after its last use`);
            break;
          case 111: if (this.destroyed.size > 0) this.destroyed.delete(base + ins.a); break; // Revive
          case 112: { // DestructureAbsorb
            const src = R[base + ins.b], t = tagOf(src);
            let v = UNIT;
            if (t === T_ARRAY || t === T_TUPLE) {
              const rest = src.items.slice(Math.min(ins.c - 1, src.items.length));
              v = rest.length === 0 ? UNIT : rest.length === 1 ? retain(rest[0])
                : t === T_ARRAY ? new ZArray(rest.map(retain)) : new ZTuple(rest.map(retain));
            }
            put(R, base + ins.a, v); break;
          }
          case 114: { // DestructureTail
            const src = R[base + ins.b], t = tagOf(src), k = ins.c, trailing = ins.e;
            const coll = t === T_ARRAY || t === T_TUPLE;
            const len = coll ? src.items.length : 0;
            const lo = Math.min(ins.d - 1, len);
            // `k` 0 counts from the front: the `from`-th item, or Unit.
            const v = k === 0 ? (coll ? retain(src.items[ins.d - 1] ?? UNIT) : UNIT)
              : trailing > 0 && len > lo + trailing && coll ? retain(src.items[len - k] ?? UNIT) : UNIT;
            put(R, base + ins.a, v); break;
          }
          case 154: { // DestroyGlobal
            const g = ins.a, name = strings[ins.b];
            if (this.destroyedGlobals.has(g)) throw plainMsg(`use after destruction: variable '${name}' was destroyed after its last use`);
            this.destroyedGlobals.set(g, name);
            if (g < this.globals.length) { const old = this.globals[g]; this.globals[g] = UNIT; release(old); }
            break;
          }

          // ── Numbers: `#|…|`, bases, formats, precision ──────────────────
          case 128: // BaseConvert
            put(R, base + ins.a, baseConvert(R[base + ins.b], ins.c)); break;
          case 137: case 138: { // FmtThousands FmtScientific
            const v = R[base + ins.b];
            const f = writtenFrom(v);
            if (f === null) throw typeMsg(`format expressions only work with numbers, got ${typeLabel(v)}`);
            const s = ins.op === 137 ? fmtThousands(f, ins.c, ins.d) : fmtScientific(f, ins.c, ins.d);
            put(R, base + ins.a, mapNumeralNumber(s, this.mode)); break;
          }
          case 155: { // Sleep
            const v = R[base + ins.a];
            if (!isInt(v)) throw typeMsg(`@~ requires integer milliseconds, got ${typeLabel(v)}`);
            if (v < 0) throw generic(`@~ requires non-negative duration, got ${v}`);
            frame.ip = ip;
            this.flush();
            if (!this.host.sleep(Number(v))) {
              this.sleepMs = Number(v);
              return SLEEP;
            }
            break;
          }

          // ── Patterns of `??` ────────────────────────────────────────────
          case 120: { // MatchInt
            const v = R[base + ins.a];
            if (!isInt(v)) throw typeError('Int', typeName(v));
            if (v === ins.b) ip = ins.c;
            break;
          }
          case 121: { // MatchRange
            const v = R[base + ins.a];
            if (!isInt(v)) throw typeMsg('range pattern type mismatch');
            if (v >= ins.b && v <= ins.c) ip = ins.d;
            break;
          }
          case 122: { // MatchCharRange
            const v = R[base + ins.a];
            if (tagOf(v) !== T_CHAR) throw typeMsg('range pattern type mismatch');
            if (v.cp >= ins.b && v.cp <= ins.c) ip = ins.d;
            break;
          }
          case 123: { // MatchStr
            if (R[base + ins.a] === strings[ins.b]) ip = ins.c;
            break;
          }
          case 124: { // MatchBool
            if (R[base + ins.a] === ins.b) ip = ins.c;
            break;
          }

          // ── Tuples and dictionaries ─────────────────────────────────────
          case 115: // MakeTuple
            put(R, base + ins.a, new ZTuple(ins.b.map(r => retain(R[base + r])))); break;
          case 116: { // MakeNamedTuple
            const map = new Map();
            for (let i = 0; i < ins.b.length; i++) map.set(strings[ins.b[i]], retain(R[base + ins.c[i]]));
            put(R, base + ins.a, new ZDict(map)); break;
          }
          case 117: // NamedTupleGet
            put(R, base + ins.a, retain(fieldGet(R[base + ins.b], strings[ins.c]))); break;

          // ── Data ────────────────────────────────────────────────────────
          case 126: { // TypeOf
            const v = retain(R[base + ins.b]);
            const tuple = tagOf(v) === T_ERROR
              ? [typeSymbolOwned(v), errorMessageLen(v), v]
              : [tagOf(v) === T_UNIT ? '##_' : refinedTypeSymbol(v), typeof v === 'string' ? textLen(v) : typeCount(v), v];
            put(R, base + ins.a, new ZTuple(tuple)); break;
          }
          case 127: put(R, base + ins.a, tagOf(R[base + ins.b]) === T_ARRAY); break; // IsArray

          // ── `!?` (GLB-010) ──────────────────────────────────────────────
          case 129: { // TryBegin
            const pending = frame.pending === null ? 0 : frame.pending.length;
            const outer = frame.catchIp;
            frame.catchIp = ins.a;
            put(R, base + ins.b, pending * 4294967296 + outer); break;
          }
          case 130: { // TryEnd
            const s = R[base + ins.a];
            frame.catchIp = typeof s === 'number' ? s % 4294967296 : NONE; break;
          }
          case 131: { // TryLand
            const s = R[base + ins.a];
            const outer = typeof s === 'number' ? s % 4294967296 : NONE;
            const keep = typeof s === 'number' ? Math.floor(s / 4294967296) : 0;
            const pending = this.inFlight ?? { tag: 0, err: generic('unknown error'), kind: '_', origin: [ip - 1, ci] };
            this.inFlight = null;
            pending.tag = ins.a;
            const value = new ZError(`##${pending.kind}(${pending.err.message})`);
            frame.catchIp = outer;
            if (frame.pending === null) frame.pending = [];
            frame.pending.length = Math.min(frame.pending.length, keep);
            frame.pending.push(pending);
            put(R, base + ins.b, value); break;
          }
          case 132: { // LoadErrorKind
            const pl = frame.pending;
            put(R, base + ins.a, pl !== null && pl.length > 0 ? pl[pl.length - 1].kind : ''); break;
          }
          case 133: { // TryHandled
            const pl = frame.pending;
            if (pl !== null && pl.length > 0 && pl[pl.length - 1].tag === ins.a) pl.pop();
            break;
          }
          case 174: { // TryCause — a failed `:>` gives way to the error it was carrying (D-07)
            const pl = frame.pending;
            if (pl !== null && pl.length > 1 && pl[pl.length - 1].tag === ins.a) {
              const first = pl[pl.length - 2].tag;
              if (first === ins.b || first === ins.c) pl.pop();
            }
            break;
          }
          case 134: { // TryRethrow
            const pl = frame.pending;
            if (pl !== null && pl.length > 0 && pl[pl.length - 1].tag === ins.a) {
              const pe = pl.pop();
              pe.err.at = pe.origin;
              pe.err.rethrowKind = pe.kind;
              throw pe.err;
            }
            break;
          }

          // ── Errors as values ────────────────────────────────────────────
          case 145: put(R, base + ins.a, tagOf(R[base + ins.b]) === T_ERROR); break; // IsError
          case 146: { // MakeError
            const m = R[base + ins.c];
            if (typeof m !== 'string') throw typeMsg(`an error's message is a String, got ${typeLabel(m)}`);
            put(R, base + ins.a, new ZError(`##${strings[ins.b]}(${m})`)); break;
          }
          case 147: { // ErrorKindIs
            const v = R[base + ins.b];
            const k = '##' + strings[ins.c];
            put(R, base + ins.a, tagOf(v) === T_ERROR && v.s.startsWith(k) && v.s[k.length] === '('); break;
          }
          case 148: { // ErrorMessage
            const v = R[base + ins.b];
            let msg = '';
            if (tagOf(v) === T_ERROR) { const i = v.s.indexOf('('); if (i >= 0 && v.s.endsWith(')')) msg = v.s.slice(i + 1, -1); }
            put(R, base + ins.a, msg); break;
          }
          case 149: throw generic(strings[ins.a]); // RaiseError
          case 150: this.pendingWb = ins.a; break; // SetupOutputWriteback

          // ── Module state ────────────────────────────────────────────────
          case 151: { // DetachGlobal
            const abs = base + ins.b, g = this.globals[ins.a], v = R[abs];
            const t = tagOf(v);
            if ((t === T_ARRAY || t === T_TUPLE || t === T_DICT) && g === v) {
              this.globals[ins.a] = UNIT;
              release(v);
              this.detached = [ins.a, abs];
            }
            break;
          }
          case 152: { // LoadGlobal
            const name = this.destroyedGlobals.get(ins.b);
            if (name !== undefined) throw plainMsg(`use after destruction: variable '${name}' was destroyed after its last use`);
            put(R, base + ins.a, retain(this.globals[ins.b] ?? UNIT)); break;
          }
          case 153: { // StoreGlobal
            if (this.destroyedGlobals.size > 0) this.destroyedGlobals.delete(ins.a);
            this.detached = null;
            if (ins.a < this.globals.length) {
              const old = this.globals[ins.a];
              this.globals[ins.a] = retain(R[base + ins.b]);
              release(old);
            }
            break;
          }

          // ── Input, and the rest ─────────────────────────────────────────
          case 159: { // ReadLine
            const w = { abs: base + ins.a, base, promptReg: ins.b, kind: ins.c };
            frame.ip = ip;
            if (!this.askLine(w)) return INPUT;
            break;
          }
          case 163: { // HotInit
            if (R[base + ins.b] === UNIT) {
              put(R, base + ins.b, true);
              const n = ins.c;
              put(R, base + ins.a, n === 'Int' ? 0 : n === 'IntOne' ? 1 : n === 'Array' ? new ZArray([]) : '');
            }
            break;
          }
          case 164: // HotCheck
            if (R[base + ins.a] === UNIT) {
              throw generic(`'${strings[ins.b]}' is undefined — did you mean '${strings[ins.b]}°' (hot definition)?`);
            }
            break;
          case 165: put(R, base + ins.a, new ZArray(this.cliArgs.slice())); break; // LoadCliArgs
          case 166: case 167: case 168: case 169: { // DeepSet DeepSetInPlace SetOne SetOneInPlace
            const dst = base + ins.a;
            const val = retain(R[base + ins.c]);
            // In Rust's order: the path is read before the tuple is refused.
            let path;
            if (ins.op === 168 || ins.op === 169) path = [R[base + ins.b]];
            else {
              const pv = R[base + ins.b];
              if (tagOf(pv) !== T_ARRAY) { release(val); throw typeError('Array', typeName(pv)); }
              path = pv.items;
            }
            if ((ins.op === 167 || ins.op === 169) && tagOf(R[dst]) === T_TUPLE) {
              release(val);
              throw generic(tupleImmutableMsg(strings[ins.d]));
            }
            try { this.deepSetIn(R, dst, path, 0, val, path.length === 1); }
            catch (e) { release(val); throw e; }
            this.detachedAt = null;
            break;
          }
          case 171: // AssertMutable
            if (tagOf(R[base + ins.a]) === T_TUPLE) throw generic(tupleImmutableMsg(strings[ins.b]));
            break;
          case 175: { // DetachAt
            const v = R[base + ins.c], t = tagOf(v);
            if (t !== T_ARRAY && t !== T_TUPLE && t !== T_DICT) break;   // a text has no owners to count
            const pv = R[base + ins.b];
            const path = ins.d ? pv.items.slice() : [pv];
            const place = placeOf(R, base + ins.a, path);
            if (place === null || slotGet(place[0], place[1]) !== v) break;
            slotSet(place[0], place[1], UNIT);
            release(v);
            this.detachedAt = [place, base + ins.c];
            break;
          }
          case 176: { // AssertAppend
            const refusal = appendRefusal(R[base + ins.a], R[base + ins.b]);
            if (refusal !== null) throw typeMsg(refusal);
            break;
          }
          case 177: // Halt
            return DONE;

          // ── `$/` fused with what reads its parts ────────────────────────
          case 95: { // StrSplitCount
            const parts = splitParts(R[base + ins.b], R[base + ins.c]);
            put(R, base + ins.a, parts.length); break;
          }

          // ── The terminal ────────────────────────────────────────────────
          case 156: // ClearScreen
            this.flush();
            this.term().clear();
            break;
          case 157: { // QueryTerminalSize
            const [cols, rows] = this.term().size();
            put(R, base + ins.a, new ZTuple([rows, cols])); break;
          }
          case 158: { // ReadKey
            frame.ip = ip;
            this.flush();
            const k = this.term().readKey(ins.b);
            if (k === undefined) {
              frame.ip = ip - 1;   // asked again on resume
              return KEY;
            }
            if (k instanceof VmErr) throw k;
            put(R, base + ins.a, mkChar(typeof k === 'number' ? k : k.codePointAt(0))); break;
          }
          case 172: { // ReadKeyMods — `<<| k, m` (D-14)
            frame.ip = ip;
            this.flush();
            const k = this.term().readKey(ins.c);
            if (k === undefined) {
              frame.ip = ip - 1;   // asked again on resume
              return KEY;
            }
            if (k instanceof VmErr) throw k;
            put(R, base + ins.a, mkChar(typeof k === 'number' ? k : k.codePointAt(0)));
            put(R, base + ins.b, this.term().mods?.() ?? 0); break;
          }
          case 160: { // PrintAt
            const { at, style } = extractPos(R[base + ins.a]);
            let text = '';
            for (const r of ins.b) text += this.numeralRepr(R[base + r]);
            this.flush();
            this.term().printAt(at, style, text);
            break;
          }
          case 161: { // EnterTui
            this.flush();
            const r = this.term().enterTui();
            if (typeof r === 'string') throw generic(r);
            this.tuiOpen++;
            if (r === true) this.tuiCaptured++;
            break;
          }
          case 162: // ExitTui
            if (this.tuiOpen > 0) {
              this.tuiOpen--;
              if (this.tuiCaptured > 0) this.tuiCaptured--;
              this.flush();
              this.term().exitTui();
            }
            break;

          // ── Other processes ─────────────────────────────────────────────
          case 135: { // BashExec
            if (ins.b.some(part => part >= 0 && holdsFunction(R[base + part]))) throw generic('cannot use function in bash command interpolation');
            // The text as written is the command; each value, its quoted words (G2).
            let cmd = '';
            for (const part of ins.b) {
              if (part < 0) { cmd += strings[~part]; continue; }
              const words = [];
              shellWords(R[base + part], words);
              cmd += words.map(quoteWord).join(' ');
            }
            frame.ip = ip;
            this.flush();
            // The host answers { printed, code, said } or { raise, message }; null has no shell.
            const r = this.host.shell ? this.host.shell(cmd) : null;
            if (r == null) throw generic(`cannot run '${cmd}': a shell command runs as a process, and the browser has none`);
            if (r.raise !== undefined) throw new VmErr(r.raise, r.message);
            // A status other than 0 is a soft ##IO error (GAP-GOL-011, D2).
            put(R, base + ins.a, r.code === 0 ? r.printed.replace(/\n+$/, '') : new ZError(`##IO(${exitFailureMessage(r.code, r.said ?? r.printed)})`)); break;
          }
          case 136: { // Execute
            const text = part => (part < 0 ? strings[~part] : repr(R[base + part]));
            const path = ins.b.length ? text(ins.b[0]) : '';
            const args = ins.b.slice(1).map(text);
            frame.ip = ip;
            this.flush();
            // { printed, code } or { raise, message }; null: no way to run one here.
            const r = this.host.subscript ? this.host.subscript(path, args) : null;
            if (r == null) throw new VmErr('IO', `cannot run '${path}': a subscript runs another file as a process, and the browser has none`);
            if (r.raise !== undefined) throw new VmErr(r.raise, r.message);
            put(R, base + ins.a, r.code === 0 ? r.printed : new ZError(`##IO(${exitFailureMessage(r.code, r.printed)})`)); break;
          }

          // ── Work over a whole value, and the forms written now and then ──
          case 46: case 49: case 50: case 83: case 84: case 85: case 86: case 87: case 89: case 90: case 91:
          case 113: case 125: case 139: case 140: case 141: case 142: case 143: case 144: case 170: case 173:
            this.rare(ins, R, base); break;

          default:
            throw new NotYet(`instruction ${ins.op} is not implemented yet`);
        }
      } catch (e) {
        // The engine's own limit on a text or a collection is a `##Memory`
        // that `!?` catches (D-35), not a crash of the whole run.
        if (e instanceof RangeError) {
          const memory = engineMemoryRefusal(e);
          if (memory) e = new VmErr('Memory', memory);
        }
        if (!(e instanceof VmErr)) throw e;
        if (e.at === undefined) e.at = [ip - 1, ci];
        if (e.abort) throw e;   // Rust returns these from `run`, past every `!?`
        const kind = e.rethrowKind ?? kindOf(e);
        e.rethrowKind = undefined;
        if (!this.raise(e, kind)) throw e;
        frame = frames[frames.length - 1];
        base = frame.base; ip = frame.ip; ci = frame.ci; code = frame.chunk.code;
      }
    }
  }

  /**
   * The instructions that walk a whole value, or that a program runs now and then.
   *
   * They are out of `exec` for its size: V8 compiles a function only up to 61 440
   * bytes of bytecode, and one byte past it `exec` runs interpreted, up to eight
   * times slower (measured 2026-12-25). `tests/test_vm_size.mjs` keeps the room.
   * One that reads or moves `ip` or the frame cannot live here.
   */
  rare(ins, R, base) {
    switch (ins.op) {
      case 46: { // StrFindPos
        const s = R[base + ins.b], pv = R[base + ins.c];
        const found = [];
        if (typeof s === 'string') {
          if (tagOf(pv) === T_CHAR) codePoints(s).forEach((c, i) => { if (c === pv.cp) found.push(i + 1); });
          else if (typeof pv === 'string') {
            if (pv === '') throw indexMsg('$?? pattern must not be empty');
            const sc = codePoints(s), pc = codePoints(pv);
            for (let i = 0; i + pc.length <= sc.length; i++) {
              let ok = true;
              for (let j = 0; j < pc.length; j++) if (sc[i + j] !== pc[j]) { ok = false; break; }
              if (ok) found.push(i + 1);
            }
          } else throw typeMsg(`$?? on string requires char or string value, got ${typeLabel(pv)}`);
        } else if (tagOf(s) === T_ARRAY || tagOf(s) === T_TUPLE) s.items.forEach((v, i) => { if (equals(v, pv)) found.push(i + 1); });
        else throw typeMsg(`$?? requires an array, tuple, or string, got ${typeLabel(s)}`);
        put(R, base + ins.a, new ZArray(found)); break;
      }
      case 49: case 50: { // StrReplace StrReplaceN
        const s = R[base + ins.b];
        if (typeof s !== 'string') throw typeMsg(`$~~ requires a string, got ${typeLabel(s)}`);
        const rep = R[base + ins.d];
        if (typeof rep !== 'string') throw typeMsg(`$~~ replacement must be a string, got ${typeLabel(rep)}`);
        let max = 0;
        if (ins.op === 50) {
          max = intFor(R, base + ins.e, '$~~ count');
          if (max < 0) throw indexMsg(`replacement count must be non-negative, got ${max}`);
        }
        const pv = R[base + ins.c];
        let pat;
        if (typeof pv === 'string') { if (pv === '') throw indexMsg('$~~ pattern must not be empty'); pat = pv; }
        else if (tagOf(pv) === T_CHAR) pat = String.fromCodePoint(pv.cp);
        else throw typeMsg(`$~~ pattern must be a string or char, got ${typeLabel(pv)}`);
        let r;
        if (max === 0) r = s.split(pat).join(rep);
        else {
          r = ''; let rest = s;
          for (let n = 0; n < max; n++) {
            const at = rest.indexOf(pat);
            if (at < 0) break;
            r += rest.slice(0, at) + rep;
            rest = rest.slice(at + pat.length);
          }
          r += rest;
        }
        put(R, base + ins.a, r); break;
      }
      case 83: { // ArrayRemoveValue — a copy made without make_mut, so not counted, as in Rust
        const val = R[base + ins.b], coll = R[base + ins.a];
        switch (tagOf(coll)) {
          case T_ARRAY: {
            const items = cloneItems(coll.items);
            const pos = items.findIndex(v => equals(v, val));
            if (pos >= 0) release(items.splice(pos, 1)[0]);
            put(R, base + ins.a, new ZArray(items)); break;
          }
          case T_TUPLE: {
            const items = cloneItems(coll.items);
            const pos = items.findIndex(v => equals(v, val));
            if (pos >= 0) release(items.splice(pos, 1)[0]);
            put(R, base + ins.a, new ZTuple(items)); break;
          }
          case T_STR: {
            let cps = codePoints(coll), out = null;
            if (tagOf(val) === T_CHAR) { const pos = cps.indexOf(val.cp); if (pos >= 0) { cps.splice(pos, 1); out = cps; } }
            else if (typeof val === 'string') {
              const pc = codePoints(val);
              if (pc.length > 0) {
                for (let i = 0; i + pc.length <= cps.length; i++) {
                  if (pc.every((c, j) => cps[i + j] === c)) { cps.splice(i, pc.length); out = cps; break; }
                }
              }
            } else throw typeMsg(`$- on string requires char or string value, got ${typeLabel(val)}`);
            if (out !== null) R[base + ins.a] = fromCps(out);
            break;
          }
          case T_DICT: {
            // `make_mut` on a clone of the register's dictionary: it always has another owner, so it copies, counted.
            let foundKey, hit = false;
            for (const [k, v] of coll.map) if (equals(v, val)) { foundKey = k; hit = true; break; }
            if (hit) {
              this.count.copied += coll.map.size;
              const map = cloneMap(coll.map);
              const removed = map.get(foundKey);
              map.delete(foundKey);
              release(removed);
              put(R, base + ins.a, new ZDict(map));
            }
            break;
          }
          default: throw typeMsg(`$- requires an array, tuple, or string, got ${typeLabel(coll)}`);
        }
        break;
      }
      case 84: { // ArrayRemoveAll
        const val = R[base + ins.b], coll = R[base + ins.a];
        switch (tagOf(coll)) {
          case T_ARRAY: case T_TUPLE: {
            const kept = coll.items.filter(v => !equals(v, val)).map(retain);
            put(R, base + ins.a, coll.t === T_ARRAY ? new ZArray(kept) : new ZTuple(kept)); break;
          }
          case T_STR: {
            let r;
            if (tagOf(val) === T_CHAR) r = fromCps(codePoints(coll).filter(c => c !== val.cp));
            else if (typeof val === 'string') r = val === '' ? coll : coll.split(val).join('');
            else throw typeMsg(`$-- on string requires char or string value, got ${typeLabel(val)}`);
            R[base + ins.a] = r; break;
          }
          case T_DICT: {
            const map = new Map();
            for (const [k, v] of coll.map) if (!equals(v, val)) map.set(k, retain(v));
            put(R, base + ins.a, new ZDict(map)); break;
          }
          default: throw typeMsg(`$-- requires an array, tuple, or string, got ${typeLabel(coll)}`);
        }
        break;
      }
      case 85: { // ArrayInsert
        const iv = R[base + ins.b];
        if (!isInt(iv)) throw typeMsg(`$+[i] index must be an integer, got ${typeLabel(iv)}`);
        if (iv <= 0) throw indexMsg(`$+[i] index must be positive (1-based, use 1 to insert at the beginning), got ${iv}`);
        const val = R[base + ins.c], coll = R[base + ins.a];
        switch (tagOf(coll)) {
          case T_ARRAY: case T_TUPLE: {
            const what = coll.t === T_ARRAY ? 'array' : 'tuple';
            if (iv > coll.items.length + 1) throw indexMsg(`$+[${iv}] index out of bounds for ${what} of length ${coll.items.length}`);
            // In place when the register is the only owner, as `$-[i]` (BUG-ZYE-014).
            this.mutAt(R, base + ins.a).items.splice(iv - 1, 0, retain(val)); break;
          }
          case T_STR: {
            const e = textInfo(coll);
            if (iv > e.n + 1) throw indexMsg(`$+[${iv}] index out of bounds for string of length ${e.n}`);
            let piece;
            if (tagOf(val) === T_CHAR) piece = String.fromCodePoint(val.cp);
            else if (typeof val === 'string') piece = val;
            else throw typeMsg(`$+[i] on string requires char or string element, got ${typeLabel(val)}`);
            R[base + ins.a] = textPut(e, Number(iv) - 1, piece); break;
          }
          case T_DICT: throw typeMsg('$+[i] is not supported on named tuples — no field name available');
          default: throw typeMsg(`$+[i] requires an array, tuple, or string, got ${typeLabel(coll)}`);
        }
        break;
      }
      case 86: case 87: { // ArrayRemoveRange ArrayRemoveCount
        needRun(R[base + ins.a], 'd$-[a..b]', noRunToRemove);
        const lo = intFor(R, base + ins.b, '$-[..] start');
        if (lo <= 0) throw indexMsg(`$-[start..] start must be positive (1-based), got ${lo}`);
        const hiOrN = intFor(R, base + ins.b + 1, ins.op === 86 ? '$-[..] end' : '$-[..] count');
        if (ins.op === 86 && hiOrN <= 0 && hiOrN !== OPEN_END) throw indexMsg(`$-[..end] end must be positive (1-based), got ${hiOrN}`);
        if (ins.op === 87 && hiOrN < 0) throw indexMsg(`$-[..] count must be non-negative, got ${hiOrN}`);
        const coll = R[base + ins.a], t = tagOf(coll);
        const len = t === T_ARRAY || t === T_TUPLE ? coll.items.length : t === T_STR ? textLen(coll) : null;
        let a = 0, b = 0;
        if (len !== null) {
          if (ins.op === 86) [a, b] = rangeBounds(lo, hiOrN, len, false);
          else {
            a = Number(lo) - 1; b = a + Number(hiOrN);
            if (a > len || b > len) throw indexMsg(`$-[${lo}:${hiOrN}] out of bounds for collection of length ${len}`);
          }
        }
        switch (t) {
          case T_ARRAY: case T_TUPLE: {
            // In place when the register is the only owner (BUG-ZYE-014).
            if (a < b && b <= coll.items.length) for (const v of this.mutAt(R, base + ins.a).items.splice(a, b - a)) release(v);
            break;
          }
          case T_DICT: throw typeMsg(dictNotPositional('d$-[a..b]', firstKey(coll)));
          case T_STR: if (a < b) R[base + ins.a] = textCut(textInfo(coll), a, b); break;
          default: throw typeMsg(`$-[..] requires an array, tuple, or string, got ${typeLabel(coll)}`);
        }
        break;
      }
      case 89: { // ArraySlice
        needRun(R[base + ins.b], 'd$[a..b]', unsliceable);
        const lo = intFor(R, base + ins.c, 'slice start'), hi = intFor(R, base + ins.c + 1, 'slice end');
        const coll = R[base + ins.b];
        let r;
        switch (tagOf(coll)) {
          case T_ARRAY: case T_TUPLE: {
            const sp = sliceSpan(lo, hi, coll.items.length);
            const items = [];
            if (sp.up) for (let i = sp.a; i < sp.b; i++) items.push(retain(coll.items[i]));
            else for (let p = sp.a; p >= sp.b; p--) items.push(retain(coll.items[p - 1]));
            r = coll.t === T_ARRAY ? new ZArray(items) : new ZTuple(items); break;
          }
          case T_DICT: throw typeMsg(dictNotPositional('d$[a..b]', firstKey(coll)));
          case T_STR: r = strSlice(coll, lo, hi); break;
          default: throw typeMsg(`cannot slice ${typeLabel(coll)} - only arrays, tuples, named tuples, and strings support slice`);
        }
        put(R, base + ins.a, r); break;
      }
      case 90: case 91: { // ArraySliceCount StrSliceCount
        needRun(R[base + ins.b], 'd$[a..b]', unsliceable);
        const lo = intFor(R, base + ins.c, 'slice start'), n = intFor(R, base + ins.c + 1, 'slice count');
        const coll = R[base + ins.b], t = tagOf(coll);
        let r;
        if (ins.op === 90 && (t === T_ARRAY || t === T_TUPLE)) {
          const [a, b] = countSpan(lo, n, coll.items.length);
          const items = coll.items.slice(a, b).map(retain);
          r = t === T_ARRAY ? new ZArray(items) : new ZTuple(items);
        } else if (ins.op === 90 && t === T_DICT) throw typeMsg(dictNotPositional('d$[a..b]', firstKey(coll)));
        else if (t === T_STR) { const e = textInfo(coll); const [a, b] = countSpan(lo, n, e.n); r = coll.slice(textBound(e, a), textBound(e, b)); }
        else throw typeMsg(`cannot slice ${typeLabel(coll)} - only arrays, tuples, named tuples, and strings support slice`);
        put(R, base + ins.a, r); break;
      }
      case 113: { // DestructureRest
        const src = R[base + ins.b], t = tagOf(src), trailing = ins.d;
        const coll = t === T_ARRAY || t === T_TUPLE;
        const len = coll ? src.items.length : 0;
        const lo = Math.min(ins.c - 1, len);
        const end = trailing > 0 && len > lo + trailing ? len - trailing : len;
        const slice = coll && lo <= end ? src.items.slice(lo, end).map(retain) : [];
        put(R, base + ins.a, t === T_TUPLE ? new ZTuple(slice) : new ZArray(slice)); break;
      }
      case 125: { // NumericEval
        const v = R[base + ins.b];
        let r;
        if (typeof v === 'string' && parsePrefixed(v) !== null) {
          r = parsePrefixed(v); // a text that names its base (D-25)
        } else if (typeof v === 'string') {
          const t = v.trim();
          let n = parseNum(t);
          if (n === null) { const a = asciiNumber(t); if (a !== null) n = parseNum(a); }
          r = n === null ? v : 'int' in n ? n.int : new ZFloat(n.float);
        } else if (isInt(v) || isFloat(v)) r = v;
        else if (tagOf(v) === T_CHAR) r = v.cp; // a character is its code (D-25)
        else r = retain(v);
        put(R, base + ins.a, r); break;
      }
      case 139: case 144: { // RoundFloat TruncFloat
        const round = ins.op === 139, f = numberToCut(R[base + ins.b], round);
        put(R, base + ins.a, new ZFloat((round ? roundWritten : truncWritten)(f, ins.c))); break;
      }
      case 140: case 141: case 142: case 143: { // FmtThousandsDyn FmtScientificDyn RoundFloatDyn TruncFloatDyn
        const n = precisionFrom(R[base + (ins.op <= 141 ? ins.d : ins.c)]);
        const src = R[base + ins.b];
        const f = ins.op <= 141 ? writtenFrom(src) : numberToCut(src, ins.op === 142);
        if (f === null) throw typeMsg(`format expressions only work with numbers, got ${typeLabel(src)}`);
        let r;
        if (ins.op === 140) r = mapNumeralNumber(fmtThousands(f, ins.c, n), this.mode);
        else if (ins.op === 141) r = mapNumeralNumber(fmtScientific(f, ins.c, n), this.mode);
        else r = new ZFloat((ins.op === 142 ? roundWritten : truncWritten)(f, n));
        put(R, base + ins.a, r); break;
      }
      case 170: { // IterNextPair — `IterNext`, but for a dictionary
        const x = R[base + ins.b], at = R[base + ins.c];
        let v;
        if (typeof x === 'string') {
          if (at >= x.length) throw plainMsg(PAST_THE_END);
          const c = x.codePointAt(at);
          R[base + ins.c] = at + (c > 0xFFFF ? 2 : 1);
          v = mkChar(c);
        } else if (x.t === T_DICT) {
          const walk = at === 0 ? (R[base + ins.c] = new KeyWalk(x)) : at;
          const key = walk.next();
          if (key === undefined) throw plainMsg(PAST_THE_END);
          v = new ZTuple([key, retain(x.map.get(key))]);
        } else {
          if (at >= x.items.length) throw plainMsg(PAST_THE_END);
          v = retain(x.items[at]);
          R[base + ins.c] = at + 1;
        }
        put(R, base + ins.a, v); break;
      }
      case 173: { // ShowCursor — `>>~ (row, col)` with nothing to print (D-16)
        const v = R[base + ins.a];
        let place;
        if (tagOf(v) === T_TUPLE && v.items.length === 2) {
          for (const it of v.items) if (!isInt(it)) throw typeMsg(`>>~ slot expects Int, got ${typeName(it)}`);
          place = v.items;
        } else throw typeMsg(`${CARET_SHAPE}, got ${typeName(v)}`);
        const caret = caretOf(Number(place[0]), Number(place[1]));
        if (caret === undefined) throw generic(CARET_RANGE);
        if (this.tuiOpen === 0) throw generic(CARET_OUTSIDE);
        this.term().setCaret?.(caret);
        break;
      }
    }
  }

  /** Rust's `vm_deep_set_in`: write `val` at `path[k..]` inside the value at holder[key]. */
  deepSetIn(holder, key, path, k, val, single) {
    if (k === path.length) { const old = slotGet(holder, key); slotSet(holder, key, val); release(old); return; }
    const col = slotGet(holder, key), step = path[k];
    switch (tagOf(col)) {
      case T_ARRAY: case T_TUPLE: {
        const container = col.t === T_ARRAY ? 'array' : 'tuple';
        const i = resolve(intStepOf(step, single, container), col.items.length, container);
        this.deepSetIn(this.mutAt(holder, key).items, i, path, k + 1, val, false);
        return;
      }
      case T_STR: {
        const e = textInfo(col);
        const i = resolve(intStepOf(step, single, 'string'), e.n, 'string');
        if (k + 1 < path.length) throw typeMsg('cannot index into Char — expected array, tuple, or string');
        let piece;
        if (tagOf(val) === T_CHAR) piece = String.fromCodePoint(val.cp);
        else if (typeof val === 'string') piece = val;
        else throw typeMsg(`$~ on string requires char or string value, got ${typeLabel(val)}`);
        // One unit for one, or a pair for a pair, in a text long enough to be
        // remembered: written in its tree, where no other unit moves (ZYJS-076).
        const width = textCodePoint(e, i) > 0xFFFF ? 2 : 1;
        const p0 = piece.charCodeAt(0);
        const pieceWidth = piece.length === 1 && !(p0 >= 0xD800 && p0 <= 0xDBFF) ? 1
          : piece.length === 2 && p0 >= 0xD800 && p0 <= 0xDBFF ? 2 : 0;
        if (pieceWidth === width && TEXT_SEEN.includes(e)) {
          slotSet(holder, key, textWrite(e, i, piece, width));
          return;
        }
        // Any other write cuts the text around the character: the two pieces
        // and the join are V8's, not a loop over every code point.
        const off = textOffset(e, i);
        slotSet(holder, key, col.slice(0, off) + piece + col.slice(off + width));
        return;
      }
      case T_DICT: {
        if (typeof step === 'string') {
          if (col.map.has(step)) { this.deepSetIn(this.mutAt(holder, key).map, step, path, k + 1, val, false); return; }
          if (k + 1 < path.length) throw keyMsg(missingKeyMsg(step, col));
          this.mutAt(holder, key).map.set(step, val);
          return;
        }
        if (isInt(step) && !single) throw typeMsg(dictNotPositional('d[n>…]$~ value', firstKey(col)));
        if (!single) throw typeMsg(`a navigation step is a position (Int) or a dictionary key (String), got ${typeLabel(step)}`);
        throw typeMsg(dictNotPositional('d[n]$~ value', firstKey(col)));
      }
    }
    if (!single) throw typeMsg(`cannot index into ${typeLabel(col)} — expected array, tuple, or string`);
    throw typeMsg(`$~ writes into a collection, and this is ${typeLabel(col)}\nhelp: use a[1]$~ v on an array or tuple, d["key"]$~ v on a #(…)`);
  }

  // ── std/ natives (stdlib_builtins.rs) ─────────────────────────────────────

  builtin(id, args) {
    const f = i => (isInt(args[i]) ? Number(args[i]) : isFloat(args[i]) ? args[i].v : null);
    const typeErr = name => generic(`mat::${name}: incompatible argument type(s) ${args.map(typeLabel).join(', ')}`);
    const unary = (name, fn) => { const x = f(0); if (x === null) throw typeErr(name); return new ZFloat(fn(x)); };
    switch (id) {
      case 0: return unary('sqrt', Math.sqrt);
      case 1: return unary('exp', Math.exp);
      case 2: { const x = f(0); if (x === null) throw typeErr('ln'); if (!(x > 0)) throw generic('mat::ln: argument must be positive'); return new ZFloat(Math.log(x)); }
      case 3: {
        const x = f(0), b = args.length > 1 ? f(1) : null;
        if (x !== null && b !== null && x > 0 && b > 0 && b !== 1) return new ZFloat(Math.log(x) / Math.log(b));
        if (x !== null && b === null && args.length < 2 && x > 0) return new ZFloat(Math.log(x));
        if (x !== null && b !== null) throw generic('mat::log: x and base must be positive; base ≠ 1');
        throw typeErr('log');
      }
      case 4: { const b = f(0), e = f(1); if (b === null || e === null) throw typeErr('pow'); return new ZFloat(powf(b, e)); }
      case 5: return unary('sin', Math.sin);
      case 6: return unary('cos', Math.cos);
      case 7: return unary('tan', Math.tan);
      case 8: { const x = f(0); if (x === null) throw typeErr('asin'); if (!(x >= -1 && x <= 1)) throw generic('mat::asin: argument must be in [-1, 1]'); return new ZFloat(Math.asin(x)); }
      case 9: { const x = f(0); if (x === null) throw typeErr('acos'); if (!(x >= -1 && x <= 1)) throw generic('mat::acos: argument must be in [-1, 1]'); return new ZFloat(Math.acos(x)); }
      case 10: return unary('atan', Math.atan);
      case 11: { const y = f(0), x = f(1); if (y === null || x === null) throw typeErr('atan2'); return new ZFloat(Math.atan2(y, x)); }
      case 12: return unary('tanh', Math.tanh);
      case 13: return unary('sinh', Math.sinh);
      case 14: return unary('cosh', Math.cosh);
      case 15: return unary('sigmoid', x => 1 / (1 + Math.exp(-x)));
      case 16: {
        const x = args[0];
        if (isInt(x)) return absInt(x);
        if (isFloat(x)) return new ZFloat(Math.abs(x.v));
        throw typeErr('abs');
      }
      case 17: case 18: {
        const name = id === 17 ? 'max' : 'min';
        if (args.length < 2) throw typeErr(name);
        const a = args[0], b = args[1];
        if (isInt(a) && isInt(b)) return id === 17 ? (b > a ? b : a) : (b < a ? b : a);
        const x = f(0), y = f(1);
        if (x === null || y === null) throw typeErr(name);
        return new ZFloat(id === 17 ? rustMax(x, y) : rustMin(x, y));
      }
      case 19: return unary('floor', Math.floor);
      case 20: return unary('ceil', Math.ceil);
      case 21: return unary('round', roundHalfAway);
      case 100: { // random::entero
        const lo = args[0], hi = args[1];
        if (!isInt(lo) || !isInt(hi)) throw generic('random::entero: expected (###, ###)');
        if (hi < lo) throw generic(`random::entero: ${lo} to ${hi} is out of range: the first is the lower one`);
        const range = BigInt(hi) - BigInt(lo) + 1n;
        return fit(BigInt(lo) + this.rngNext() % range);
      }
      case 101: { // random::rango
        const n = args[0];
        if (!isInt(n)) throw generic('random::rango: expected ###');
        if (n <= 0) throw generic(`random::rango: ${n} is out of range: it goes from 1`);
        return fit(this.rngNext() % BigInt(n));
      }
      case 102: return new ZFloat((Number(this.rngNext() % 201n) - 100) / 1000); // random::peso_f64
      case 103: { // random::semilla
        const n = args[0];
        if (!isInt(n)) throw generic('random::semilla: expected ###');
        this.rng = rngState(BigInt.asUintN(64, BigInt(n)));
        return UNIT;
      }
    }
    throw new NotYet(`std builtin ${id} is not implemented yet`);
  }

  /** xoshiro256++ seeded by splitmix64: `zymbol_intrinsics::random`, step for step. */
  rngNext() {
    if (this.rng === null) this.rng = rngState(this.host.entropy());
    const s = this.rng;
    const result = (rotl((s[0] + s[3]) & M64, 23n) + s[0]) & M64;
    const t = (s[1] << 17n) & M64;
    s[2] ^= s[0]; s[3] ^= s[1]; s[1] ^= s[2]; s[0] ^= s[3];
    s[2] ^= t; s[3] = rotl(s[3], 45n);
    return result;
  }
}

const M64 = (1n << 64n) - 1n;
const rotl = (x, k) => ((x << k) | (x >> (64n - k))) & M64;
function rngState(seed) {
  let x = seed;
  const out = [];
  for (let i = 0; i < 4; i++) {
    x = (x + 0x9E3779B97F4A7C15n) & M64;
    let z = x;
    z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & M64;
    z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & M64;
    out.push(z ^ (z >> 31n));
  }
  return out;
}

// ── Small helpers kept out of the class so the loop calls them directly ──────

function frameOf(base, ci, chunk, ret, wb) {
  return { base, ip: 0, ci, chunk, ret, catchIp: NONE, pending: null, wb, work: null };
}

// What `callBack` keeps between two answers: `next()` gives the arguments of the
// call to make, or null when there is none left; `take(answer)` is what it said.

/** `$^` with a comparator: the bottom-up merge sort all the engines run, call for call. */
class SortWork {
  constructor(fn, items) {
    this.fn = fn; this.slot = 0;
    this.items = items;          // every element, whatever happens to the order
    this.src = items; this.merged = [];
    this.width = 1;
    this.asked = false;          // whether `b before a` is being asked, `a before b` having been denied
    this.open(0);
  }

  /** The two runs that start at `lo`, to be merged. */
  open(lo) {
    const n = this.src.length;
    this.lo = this.i = lo;
    this.mid = this.j = Math.min(lo + this.width, n);
    this.hi = Math.min(lo + 2 * this.width, n);
  }

  next() {
    const n = this.src.length;
    while (this.i >= this.mid || this.j >= this.hi) {
      const { src, merged } = this;
      while (this.i < this.mid) merged.push(src[this.i++]);
      while (this.j < this.hi) merged.push(src[this.j++]);
      let lo = this.lo + 2 * this.width;
      if (lo >= n) {
        this.src = merged; this.merged = [];
        this.width *= 2;
        if (this.width >= n) return null;
        lo = 0;
      }
      this.open(lo);
    }
    const a = this.src[this.i], b = this.src[this.j];
    return this.asked ? [retain(b), retain(a)] : [retain(a), retain(b)];
  }

  take(answer) {
    if (typeof answer !== 'boolean') { release(answer); throw typeMsg(`sort comparator must return a Bool, got ${typeName(answer)}`); }
    if (!this.asked && !answer) { this.asked = true; return; }
    this.merged.push(this.asked && answer ? this.src[this.j++] : this.src[this.i++]);
    this.asked = false;
  }

  result() { return new ZArray(this.src); }
  drop() { for (const v of this.items) release(v); }
}

/** `$/` fused with `$>` (96), `$|` (97) or `$<` (98): one call for each part. */
class SplitWork {
  constructor(op, fn, parts, acc) {
    this.fn = fn; this.slot = 0;
    this.op = op; this.parts = parts; this.i = 0;
    this.acc = acc; this.out = [];
  }

  next() {
    if (this.i >= this.parts.length) return null;
    const part = this.parts[this.i++];
    if (this.op !== 98) return [part];
    const acc = this.acc;
    this.acc = UNIT;
    return [acc, part];
  }

  take(answer) {
    if (this.op === 98) this.acc = answer;
    else if (this.op === 96) this.out.push(answer);
    else if (answer === true) this.out.push(this.parts[this.i - 1]);
    else if (answer !== false) { release(answer); throw typeMsg(`filter lambda must return boolean, got ${typeLabel(answer)}`); }
  }

  result() { return this.op === 98 ? this.acc : new ZArray(this.out); }
  drop() { release(this.acc); for (const v of this.out) release(v); }
}

/** Rust's `put_reg`: write a register, letting go of what it held. */
function put(R, i, v) {
  const old = R[i];
  R[i] = v;
  if (typeof old === 'object' && old.rc > 0) release(old);
}

const isFloat = v => typeof v === 'object' && v.t === T_FLOAT;
function truthy(v) {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  return v !== UNIT;
}

// rf2: both arithmetic operands as floats, or the operator's refusal. The second
// comes back through `rf2b` so the hot path allocates nothing.
let rf2b = 0;
function rf2(x, y, op) {
  const a = typeof x === 'number' ? x : isFloat(x) ? x.v : typeof x === 'bigint' ? Number(x) : null;
  const b = typeof y === 'number' ? y : isFloat(y) ? y.v : typeof y === 'bigint' ? Number(y) : null;
  if (a === null || b === null) throw typeMsg(arithTypeError(op, x, y));
  rf2b = b;
  return a;
}
function rf(x) {
  if (isInt(x)) return Number(x);
  if (isFloat(x)) return x.v;
  throw typeError('Float', typeName(x));
}

/** `ord_lt` … `ord_ge`: 0 <, 1 <=, 2 >, 3 >=. INCOMPARABLE is false in all four. */
function ordTest(which, r) {
  switch (which) {
    case 0: return r === -1;
    case 1: return r === -1 || r === 0;
    case 2: return r === 1;
    default: return r === 1 || r === 0;
  }
}

function globalValue(g) {
  switch (g.k) {
    case 'Int': return g.v;
    case 'Float': return new ZFloat(g.v);
    case 'Bool': return g.v;
    case 'Char': return mkChar(g.cp);
    case 'Str': return g.v;
    case 'Unit': return UNIT;
    case 'Array': return new ZArray(g.items.map(globalValue));
    case 'Tuple': return new ZTuple(g.items.map(globalValue));
    case 'Dict': return new ZDict(new Map(g.fields.map(([k, x]) => [k, globalValue(x)])));
  }
  throw new Error(`unknown global initializer ${g.k}`);
}

// ── `<<` with a type (vm_validate_input) ─────────────────────────────────────

function describeInputKind(kind) {
  switch (kind.k) {
    case 'Raw': return 'text';
    case 'Text': return kind.max == null ? 'text' : `text of up to ${kind.max} characters`;
    case 'Numeric': case 'Float': return 'a number';
    case 'Decimal': return `a number with up to ${kind.total} digits and ${kind.decimals} decimals`;
    case 'Int': return kind.maxDigits == null ? 'an integer' : `an integer of up to ${kind.maxDigits} digits`;
    case 'Char': return 'a single character';
  }
}

function validateInput(s, kind) {
  const bad = () => ({ ok: false, hint: describeInputKind(kind) });
  switch (kind.k) {
    case 'Raw': return { ok: true, value: s };
    case 'Numeric': {
      let n = parseNum(s);
      if (n === null) { const a = asciiNumber(s); n = a === null ? null : parseNum(a); }
      if (n === null) return { ok: true, value: s };
      return { ok: true, value: 'int' in n ? n.int : new ZFloat(n.float) };
    }
    case 'Float': {
      const n = parseNum(asciiDigits(s));
      if (n === null) return bad();
      return { ok: true, value: new ZFloat('int' in n ? Number(n.int) : n.float) };
    }
    case 'Decimal': {
      const t = asciiDigits(s);
      const n = parseNum(t);
      if (n === null) return bad();
      const body = t[0] === '+' || t[0] === '-' ? t.slice(1) : t;
      let intD = 0, fracD = 0, dot = false;
      for (const c of body) {
        if (c === '.') { if (dot) return bad(); dot = true; }
        else if (c >= '0' && c <= '9') { if (dot) fracD++; else intD++; }
        else return bad();
      }
      if (fracD > kind.decimals || intD + fracD > kind.total) return bad();
      return { ok: true, value: new ZFloat('int' in n ? Number(n.int) : n.float) };
    }
    case 'Int': {
      const t = asciiDigits(s);
      if (!/^[+-]?[0-9]+$/.test(t)) return bad();
      const n = readInt(t);
      if (n === null) return bad();
      if (kind.maxDigits != null && t.replace(/[^0-9]/g, '').length > kind.maxDigits) return bad();
      return { ok: true, value: n };
    }
    case 'Text':
      if (kind.max != null && charLen(s) > kind.max) return bad();
      return { ok: true, value: s };
    case 'Char': {
      const cps = codePoints(s);
      return cps.length === 1 ? { ok: true, value: mkChar(cps[0]) } : bad();
    }
  }
}

/**
 * What in `program` this machine cannot run yet — an instruction or a std/
 * native — or null. Asked before running, so a program is never half run.
 */
export function unsupportedIn(program, opsTable) {
  const NATIVES = new Set([...Array(22).keys(), 100, 101, 102, 103, ...BRIDGED]);
  for (const c of [program.main, ...program.functions]) {
    for (const ins of c.code) {
      const name = opsTable[ins.op][0];
      if (!IMPLEMENTED.has(name)) return `instruction ${name}`;
      if (name === 'CallBuiltin' && !NATIVES.has(ins.b)) return `std native #${ins.b}`;
    }
  }
  return null;
}

/** The instructions this machine runs today, by name: what tools/isa_usage.mjs counts against. */
export const IMPLEMENTED = new Set([
  'LoadInt', 'LoadFloat', 'LoadBool', 'LoadStr', 'LoadChar', 'LoadUnit', 'MakeFunc', 'MakeLambda', 'MakeClosure',
  'CopyReg', 'MoveReg', 'AddInt', 'SubInt', 'MulInt', 'DivInt', 'ModInt', 'PowInt', 'NegInt',
  'AddIntImm', 'SubIntImm', 'MulIntImm', 'CmpEqImm', 'CmpNeImm', 'CmpLtImm', 'CmpLeImm', 'CmpGtImm', 'CmpGeImm',
  'AddFloat', 'SubFloat', 'MulFloat', 'DivFloat', 'PowFloat', 'NegFloat', 'IntToFloat', 'FloatToIntRound',
  'FloatToIntTrunc', 'IntToChar', 'ConcatStr', 'ConcatBuild', 'StrLen', 'StrRepeat', 'StrSplit', 'IterOver',
  'IterNext', 'BuildStr', 'CmpEq', 'CmpNe', 'CmpLt', 'CmpLe', 'CmpGt', 'CmpGe', 'And', 'Or', 'Not', 'IsInt',
  'AsLoopCond', 'Jump', 'JumpIf', 'JumpIfNot', 'JumpIfNotCond', 'RangeStep', 'IterStep', 'Call', 'TailCall',
  'Return', 'CallDynamic', 'CallBuiltin', 'Print', 'PrintNewline', 'SetNumeralMode', 'NewArray', 'ArrayPush',
  'ArrayGet', 'ArrayLen', 'ArrayContains', 'HofItems', 'HofNext', 'HofRebuild', 'ArraySort', 'DestructureCheck',
  'LoopStepCheck', 'LoopBoundsCheck', 'CallableCheck', 'CallableCheckNamed', 'NavRangeCheck', 'NavStepCheck',
  'MakeTuple', 'MakeNamedTuple', 'NamedTupleGet', 'RequireDict', 'RequireBool', 'TypeOf', 'IsArray',
  'MatchInt', 'MatchRange', 'MatchCharRange', 'MatchStr', 'MatchBool',
  'TryBegin', 'TryEnd', 'TryLand', 'LoadErrorKind', 'TryHandled', 'TryRethrow', 'TryCause', 'IsError', 'MakeError',
  'ErrorKindIs', 'ErrorMessage', 'RaiseError', 'SetupOutputWriteback', 'DetachGlobal', 'LoadGlobal',
  'StoreGlobal', 'ReadLine', 'HotInit', 'HotCheck', 'LoadCliArgs', 'DeepSet', 'DeepSetInPlace', 'SetOne', 'SetOneInPlace',
  'IterNextPair', 'AssertMutable', 'ReadKeyMods', 'DetachAt', 'AssertAppend', 'Halt',
  'StrContains', 'StrSlice', 'StrFindPos', 'StrInsert', 'StrRemove', 'StrReplace', 'StrReplaceN',
  'ArrayRemove', 'ArrayRemoveValue', 'ArrayRemoveAll', 'ArrayInsert', 'ArrayRemoveRange', 'ArrayRemoveCount',
  'ArraySlice', 'ArraySliceCount', 'StrSliceCount', 'OutputSlotCheck', 'Pos', 'DestroyLocal', 'CheckAlive',
  'Revive', 'DestructureAbsorb', 'DestructureRest', 'DestructureTail', 'DestroyGlobal', 'NumericEval',
  'BaseConvert', 'FmtThousands', 'FmtScientific', 'RoundFloat', 'TruncFloat', 'FmtThousandsDyn',
  'FmtScientificDyn', 'RoundFloatDyn', 'TruncFloatDyn', 'Sleep',
  'StrSplitCount', 'StrSplitMap', 'StrSplitFilter', 'StrSplitReduce',
  'ClearScreen', 'QueryTerminalSize', 'ReadKey', 'ShowCursor', 'PrintAt', 'EnterTui', 'ExitTui', 'BashExec', 'Execute',
]);
