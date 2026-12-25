// SPDX-License-Identifier: AGPL-3.0-only
// Part of zymbol_vm.js (a port of crates/zymbol-vm; see values.js for the notice).
//
// Numbers written the way Rust's `format!` writes them, for `#,` `#^` `#.` `#!`.
//
// JavaScript's toFixed/toExponential round an exact tie up; Rust rounds it to
// even, from the exact binary value: `#^.1|1.25|` is `1.2e0` in both Rust
// engines and `1.3e+0` from toExponential(1). So the digits here come from the
// exact decimal expansion of the double (BigInt), rounded half to even — which
// is what Rust's flt2dec does in its exact mode.

import { floatText } from './values.js';

/** LLVM's `__powidf2`, which `f64::powi` compiles to: square-and-multiply, then the reciprocal. */
export function powi(a, b) {
  const recip = b < 0;
  let n = Math.abs(b), r = 1;
  for (;;) {
    if (n & 1) r *= a;
    n = Math.floor(n / 2);
    if (n === 0) break;
    a *= a;
  }
  return recip ? 1 / r : r;
}

/** Rust's `f64::round`: half away from zero. */
export const roundHalfAway = f => (f < 0 ? -Math.round(-f) : Math.round(f));

const T40 = 2 ** 40;
/** `written_digits`: the shortest digits that read back, and the exponent of the first. */
function writtenDigits(x) {
  if (typeof x === 'bigint') {
    const all = String(x < 0n ? -x : x);
    return { digits: all.replace(/0+$/, ''), exp: all.length - 1 };
  }
  const [mantissa, e] = Math.abs(x).toExponential().split('e');
  return { digits: mantissa.replace('.', ''), exp: Number(e) };
}

/**
 * `num::decimals_written`: `x` to `n` decimals from the digits it is written
 * with, rounded with a half going away from zero (D-06) or cut (D-08). The Rust
 * function says why; both answer the same bits.
 */
function decimalsWritten(x, n, round) {
  if (!Number.isFinite(x) || x === 0) return x;
  const abs = Math.abs(x), neg = x < 0;
  if (n <= 15) {
    const m = powi(10, n), t = abs * m;
    if (t < T40) {
      const floor = Math.floor(t), frac = t - floor;
      if (round ? Math.abs(frac - 0.5) > 1e-3 : frac > 1e-3 && frac < 1 - 1e-3) {
        const r = (round && frac > 0.5 ? floor + 1 : floor) / m;
        return neg ? -r : r;
      }
    }
  }
  const { digits, exp } = writtenDigits(x);
  const keep = exp + 1 + n;
  if (keep >= digits.length) return x;
  if (keep < 0) return neg ? -0 : 0;
  let kept = BigInt('0' + digits.slice(0, keep));
  if (round && digits[keep] >= '5') kept += 1n;
  const r = Number(`${kept}e-${n}`);
  return neg ? -r : r;
}
export const roundWritten = (x, n) => decimalsWritten(x, n, true);
export const truncWritten = (x, n) => decimalsWritten(x, n, false);

/** `num::sci_written`: `#^.N` and `#^!N`, by the same two rules (D-08, D-09). */
function sciWritten(x, n, round) {
  if (typeof x === 'number' && !Number.isFinite(x)) return rustExpShortest(x);
  let { digits, exp } = x === 0 ? { digits: '0', exp: 0 } : writtenDigits(x);
  if (digits.length > n + 1) {
    const up = round && digits[n + 1] >= '5';
    digits = digits.slice(0, n + 1);
    if (up) {
      digits = (BigInt(digits) + 1n).toString();
      if (digits.length > n + 1) { digits = digits.slice(0, n + 1); exp++; }
    }
  }
  digits = digits.padEnd(n + 1, '0');
  return `${x < 0 ? '-' : ''}${digits[0]}${n > 0 ? '.' + digits.slice(1) : ''}e${exp}`;
}

/**
 * A Float in a JSON text, as serde_json writes it: `1.0`, never `1`, which
 * would read back as an Int; an exponent from 1e16 up and below 1e-5.
 */
export function jsonFloat(f) {
  if (!Number.isFinite(f)) return 'null';
  if (f === 0) return isNeg(f) ? '-0.0' : '0.0';
  const { digits, exp } = writtenDigits(f);
  if (exp >= -5 && exp < 16) { const s = floatText(f); return s.includes('.') ? s : s + '.0'; }
  const m = digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits;
  return `${f < 0 ? '-' : ''}${m}e${exp < 0 ? '-' : '+'}${Math.abs(exp)}`;
}

/** The exact value of a finite double as `digits × 10^exp10`, digits without leading zeros. */
function exactDecimal(x) {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  const hi = view.getUint32(0), lo = view.getUint32(4);
  const e = (hi >>> 20) & 0x7FF;
  let m = (BigInt(hi & 0xFFFFF) << 32n) | BigInt(lo);
  let E;
  if (e === 0) E = -1074; else { m |= 1n << 52n; E = e - 1075; }
  if (m === 0n) return { digits: '0', exp10: 0 };
  if (E >= 0) return { digits: (m << BigInt(E)).toString(), exp10: 0 };
  return { digits: (m * 5n ** BigInt(-E)).toString(), exp10: E };
}

/** `keep` rounded by what follows it, half to even. Returns the digits and whether they grew a digit. */
function roundDigits(keep, rest) {
  let up = false;
  if (rest.length > 0) {
    if (rest[0] > '5') up = true;
    else if (rest[0] === '5') up = /[1-9]/.test(rest.slice(1)) || (Number(keep[keep.length - 1] ?? '0') % 2 === 1);
  }
  if (!up) return { digits: keep, carry: false };
  const n = (BigInt(keep === '' ? '0' : keep) + 1n).toString();
  return { digits: n, carry: n.length > keep.length };
}

const isNeg = x => x < 0 || Object.is(x, -0);

/** `format!("{:.N}", x)`. */
export function rustFixed(x, n) {
  if (Number.isNaN(x)) return 'NaN';
  if (x === Infinity) return 'inf';
  if (x === -Infinity) return '-inf';
  const sign = isNeg(x) ? '-' : '';
  const { digits, exp10 } = exactDecimal(Math.abs(x));
  // x × 10^n = digits × 10^(exp10 + n): an integer to round, then a point n from the right.
  const shift = exp10 + n;
  let int;
  if (shift >= 0) int = digits + '0'.repeat(shift);
  else {
    const cut = digits.length + shift;
    const keep = cut > 0 ? digits.slice(0, cut) : '';
    const rest = cut > 0 ? digits.slice(cut) : '0'.repeat(-cut) + digits;
    int = roundDigits(keep, rest).digits || '0';
  }
  int = int.replace(/^0+(?=.)/, '');
  if (n === 0) return sign + int;
  const padded = int.padStart(n + 1, '0');
  return `${sign}${padded.slice(0, -n)}.${padded.slice(-n)}`;
}

/** `format!("{:e}", x)`: the shortest digits that read back, exponent without a `+`. */
export function rustExpShortest(x) {
  if (Number.isNaN(x)) return 'NaN';
  if (x === Infinity) return 'inf';
  if (x === -Infinity) return '-inf';
  if (x === 0) return isNeg(x) ? '-0e0' : '0e0';
  return x.toExponential().replace('e+', 'e');
}

/** `fmt_comma_digits`. */
function commaDigits(digits) {
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ',';
    out += digits[i];
  }
  return out;
}

/**
 * `vm_fmt_thousands`: kind 0 none, 1 round, 2 truncate, to `n` decimals. An Int
 * past 2⁵³ comes as a BigInt (int64.js) and is written by its own digits.
 */
export function fmtThousands(num, kind, n) {
  if (typeof num === 'bigint') {
    const s = commaDigits(String(num < 0n ? -num : num)) + (kind !== 0 && n > 0 ? '.' + '0'.repeat(n) : '');
    return num < 0n ? '-' + s : s;
  }
  if (kind === 1) num = roundWritten(num, n);
  else if (kind === 2) num = truncWritten(num, n);
  const neg = num < 0;
  const abs = Math.abs(num);
  const intPart = Math.floor(abs);
  let s = commaDigits(floatText(intPart));
  if (kind === 0) {
    const full = floatText(abs);
    const dot = full.indexOf('.');
    if (dot >= 0) s += full.slice(dot);
  } else if (n > 0) {
    const fs = rustFixed(abs - intPart, n);
    const dot = fs.indexOf('.');
    if (dot >= 0) s += fs.slice(dot);
  }
  return neg ? '-' + s : s;
}

/** `vm_fmt_scientific`. */
export function fmtScientific(num, kind, n) {
  if (typeof num === 'bigint' && kind === 0) {
    const { digits, exp } = writtenDigits(num);
    return `${num < 0n ? '-' : ''}${digits[0]}${digits.length > 1 ? '.' + digits.slice(1) : ''}e${exp}`;
  }
  if (kind === 0) return rustExpShortest(num);
  return sciWritten(num, n, kind === 1);
}
