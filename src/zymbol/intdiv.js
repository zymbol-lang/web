// SPDX-License-Identifier: AGPL-3.0-only
//
// `/!`, integer division (D-02, D-11 of v0.0.13): the rule both browser engines
// share, as `int_div` and `int_div_refusal` of zymbol-common/src/num.rs are the
// rule both Rust engines share.

/**
 * `a /! b`, `b` not zero: the quotient cut toward zero. Exact, and `a / b` is
 * not: above 2^53 / b the double nearest the quotient can be the next integer.
 * Taking the remainder off first leaves a division with none.
 */
export const intDiv = (a, b) => (a - a % b) / b + 0;

/** What `/!` says when an operand is a number but not an Int. */
export const intDivRefusal = (left, right) =>
  `/! requires Int operands: ${left}, ${right} — use / to divide a Float, or ##! to truncate it first`;
