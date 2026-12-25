// SPDX-License-Identifier: AGPL-3.0-only
//
// The integer of Zymbol in the browser: ±(2⁶³ − 1) (D-03, v0.0.13), the rule
// both browser engines share as `zymbol_common::num` is the rule both Rust
// engines share.
//
// An Int is held in one of two JavaScript types, and its size alone decides
// which: a Number while it is within ±(2⁵³ − 1), a BigInt outside. So a value
// has one form, `===` between two Ints is equality, and the numbers of nearly
// every program never touch BigInt, which costs some fifteen times as much.
// `<`, `>` and `==` between a BigInt and a Number compare the exact values,
// which is what D-16 asks of an Int against a Float; arithmetic between the two
// throws, and goes through the functions below.

export const ZY_INT_MAX = 9223372036854775807n;
const SAFE = Number.MAX_SAFE_INTEGER;
const SAFE_BIG = BigInt(SAFE);

/** An Int of the VM, whichever form it has. */
export const isInt = v => typeof v === 'number' || typeof v === 'bigint';

/** A BigInt in the form an Int of its size has, or null past the range. */
export function fit(b) {
  if (b <= SAFE_BIG && b >= -SAFE_BIG) return Number(b);
  return b <= ZY_INT_MAX && b >= -ZY_INT_MAX ? b : null;
}

/** The integers a double holds exactly. A result past them was rounded. */
const safe = r => r <= SAFE && r >= -SAFE;

// Each answers an Int, or null when the result leaves the range. A Number
// result within ±(2⁵³ − 1) is exact: rounding never brings one back in. `+ 0`
// turns JavaScript's -0 into the one zero an Int has.

export function addInt(a, b) {
  if (typeof a === 'number' && typeof b === 'number') { const r = a + b; if (safe(r)) return r; }
  return fit(BigInt(a) + BigInt(b));
}
export function subInt(a, b) {
  if (typeof a === 'number' && typeof b === 'number') { const r = a - b; if (safe(r)) return r + 0; }
  return fit(BigInt(a) - BigInt(b));
}
export function mulInt(a, b) {
  if (typeof a === 'number' && typeof b === 'number') { const r = a * b; if (safe(r)) return r + 0; }
  return fit(BigInt(a) * BigInt(b));
}

/** The range is symmetric: every Int has its negative. */
export const negInt = a => (typeof a === 'number' ? 0 - a : -a);
export const absInt = a => (a < 0 ? negInt(a) : a);

/**
 * `a /! b`, `b` not zero: the quotient cut toward zero (D-02). `a / b` alone is
 * not exact: above 2^53 / b the double nearest the quotient can be the next
 * integer. Taking the remainder off first leaves a division with none.
 */
export function intDiv(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return (a - a % b) / b + 0;
  return fit(BigInt(a) / BigInt(b));
}
/** `a % b`, `b` not zero: what `/!` leaves over, with the sign of `a`. */
export function remInt(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a % b + 0;
  return fit(BigInt(a) % BigInt(b));
}

/** What `/!` says when an operand is a number but not an Int (D-11). */
export const intDivRefusal = (left, right) =>
  `/! requires Int operands: ${left}, ${right} — use / to divide a Float, or ##! to truncate it first`;

/** `base ^ exp`, `exp` not negative. */
export function powInt(base, exp) {
  if (base === 0) return exp === 0 ? 1 : 0;
  if (base === 1) return 1;
  if (base === -1) return remInt(exp, 2) === 0 ? 1 : -1;
  // |base| ≥ 2: the loop leaves the range within 63 steps.
  let acc = 1;
  for (let i = 0; i < exp; i++) { acc = mulInt(acc, base); if (acc === null) return null; }
  return acc;
}

const bits = x => x.toString(2).length;

/**
 * `a / b` of two Ints, `b` not zero: the Float nearest the quotient. Rounding
 * both operands first would round twice above 2⁵³ (`zymbol_common::num::div`).
 */
export function divInt(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a / b;
  const neg = (a < 0) !== (b < 0);
  const n = BigInt(absInt(a)), d = BigInt(absInt(b));
  // A quotient of 55 bits or more, whose last bit says whether anything is left
  // over: the conversion to a double then rounds once, and rightly.
  const shift = Math.max(0, 55 + bits(d) - (n === 0n ? 0 : bits(n)));
  const m = n << BigInt(shift);
  const q = Number((m / d) | (m % d === 0n ? 0n : 1n)) / 2 ** shift;
  return neg ? -q : q;
}

/** A Float with no fraction as an Int, or null: not finite, or past the range. */
export function intFromFloat(f) {
  if (safe(f)) return f + 0;
  return Number.isFinite(f) ? fit(BigInt(f)) : null;
}

/** An Int written in ASCII digits, with or without a sign; null if it is not one or does not fit. */
export function readInt(text) {
  if (!/^[+-]?[0-9]+$/.test(text)) return null;
  const n = Number(text) + 0;
  if (safe(n)) return n;
  return fit(BigInt(text[0] === '+' ? text.slice(1) : text));
}

/**
 * The 0-based offset of a 1-based position, negative from the end. A Number,
 * always: no collection is long enough for a BigInt to land in, and the nearest
 * double of one is as far outside as it is.
 */
export function offsetOf(pos, len) {
  const n = Number(pos);
  return n < 0 ? len + n : n - 1;
}

// ── JSON, whose integers JavaScript's own parser rounds ──────────────────────

const NUMBER_OR_STRING = /"(?:[^"\\]|\\.)*"|-?[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/g;

/**
 * `JSON.parse`, with every number that JavaScript would lose handed to
 * `number(text)`: an integer of sixteen digits or more, and one written with a
 * point or an exponent — or `-0` — which is a Float whatever its value. Throws
 * what `JSON.parse` throws.
 */
export function parseJson(text, number) {
  const plain = JSON.parse(text);
  if (!/[0-9]{16}|[0-9][.eE]|-0/.test(text)) return plain;
  // A control character cannot stand raw in a JSON string, and a random tail
  // keeps an escaped one from being taken for it.
  const mark = `\u0001${Math.random()}:`;
  const marked = text.replace(NUMBER_OR_STRING, t =>
    (t[0] === '"' || !/[0-9]{16}|[.eE]|^-0$/.test(t) ? t : JSON.stringify(mark + t)));
  return JSON.parse(marked, (_, v) =>
    (typeof v === 'string' && v.startsWith(mark) ? number(v.slice(mark.length)) : v));
}
