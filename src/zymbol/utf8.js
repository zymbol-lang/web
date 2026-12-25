// SPDX-License-Identifier: AGPL-3.0-only
//
// std/text's `utf8` and `from_utf8` (C-2): a text and the bytes UTF-8 writes
// it with, both ways. A byte is a Char from 0x00 to 0xFF (D-22), so the bytes
// are a text too, one character each. The rules and the words of every
// message are those of `zymbol_intrinsics::bytes` in Rust.
//
// `from_utf8` validates by hand instead of asking TextDecoder: the soft
// `##IO` counts the bytes that were UTF-8 before the first that is not, as
// Rust's `valid_up_to` does, and TextDecoder says only that something failed.
// The rules are Unicode's Table 3-7 — no overlong forms, no surrogates,
// nothing past U+10FFFF — which are Rust's and TextDecoder's alike.

const ENCODER = new TextEncoder();
const DECODER = new TextDecoder('utf-8');

/** A run of bytes as a text of bytes, one Char 0x00–0xFF each. */
export function textOf(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    out += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  }
  return out;
}

/** `text::utf8(s)`: the bytes of `s` in UTF-8, as a text of bytes. */
export function utf8Of(s) {
  return textOf(ENCODER.encode(s));
}

/** How many leading bytes are UTF-8: `bytes.length` when all of them are. */
export function validUpTo(b) {
  const n = b.length;
  let i = 0;
  while (i < n) {
    const x = b[i];
    if (x < 0x80) { i++; continue; }
    let need, lo = 0x80, hi = 0xBF;
    if (x >= 0xC2 && x <= 0xDF) need = 1;
    else if (x === 0xE0) { need = 2; lo = 0xA0; }
    else if ((x >= 0xE1 && x <= 0xEC) || x === 0xEE || x === 0xEF) need = 2;
    else if (x === 0xED) { need = 2; hi = 0x9F; }
    else if (x === 0xF0) { need = 3; lo = 0x90; }
    else if (x >= 0xF1 && x <= 0xF3) need = 3;
    else if (x === 0xF4) { need = 3; hi = 0x8F; }
    else return i;
    for (let k = 1; k <= need; k++) {
      const y = b[i + k];
      const [l, h] = k === 1 ? [lo, hi] : [0x80, 0xBF];
      if (y === undefined || y < l || y > h) return i;
    }
    i += need + 1;
  }
  return n;
}

/**
 * `text::from_utf8(b)`: `{ text }`, or `{ notAByte: c }` for a Char past
 * 0xFF (a `##Range`), or `{ valid }` when the bytes are not UTF-8 (a soft
 * `##IO`) — `valid` of them were.
 */
export function fromUtf8(s) {
  const { bytes, notAByte: c } = textBytes(s);
  if (c !== undefined) return { notAByte: c };
  const valid = validUpTo(bytes);
  if (valid < bytes.length) return { valid };
  return { text: DECODER.decode(bytes) };
}

/** The refusal of a Char that is no byte (Rust's `not_a_byte_from_utf8`). */
export function notAByte(c) {
  const cp = c.codePointAt(0);
  return `text::from_utf8: '${c}' is U+${cp.toString(16).toUpperCase().padStart(4, '0')}, out of range for a byte: a byte is a Char from 0x00 to 0xFF`;
}

/** The words of the soft `##IO` (Rust's `not_utf8`). */
export function notUtf8(valid) {
  return `text::from_utf8: not UTF-8 after ${valid} valid bytes`;
}

/** The way back of `textOf`: `{ bytes }`, or `{ notAByte: c }` for the first Char that is none. */
export function textBytes(text) {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) > 0xFF) return { notAByte: String.fromCodePoint(text.codePointAt(i)) };
    bytes[i] = text.charCodeAt(i);
  }
  return { bytes };
}
