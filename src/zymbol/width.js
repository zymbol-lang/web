// SPDX-License-Identifier: AGPL-3.0-only
//
// Display columns, as the Rust engines' `std/term` measures them (ZYJS-075):
// `UnicodeWidthChar::width` for a Char and `UnicodeWidthStr::width` for a
// String, from the `unicode-width` crate. A port of its `lookup_width`,
// `single_char_width`, `width_in_str` and `str_width` (src/tables.rs, The Rust
// Project Developers, MIT OR Apache-2.0), function for function, over the
// tables tools/gen_width.mjs reads out of that file (width_tables.js).
//
// The width of a string is not the sum of its characters': the crate walks it
// from the end with a state machine, so a family joined by ZWJ is 2 and not 6,
// a skin tone adds nothing to the emoji before it, a syllable of jamo is 2, an
// Arabic lam-alef is one, and CR LF is 1. And a control character counts 1
// inside a string while a Char of one counts 0 (`None`, read as 0 by both Rust
// engines). The state is a 16-bit `WidthInfo`; the bit operations are the
// crate's, in the same order. tests/test_width.mjs holds this to the binary.

import {
  WIDTH_ROOT, WIDTH_MIDDLE, WIDTH_LEAVES, NON_TRANSPARENT_ZERO_WIDTHS,
  EMOJI_PRESENTATION_LEAVES, EMOJI_PRESENTATION_INDEX, TEXT_PRESENTATION, EMOJI_MODIFIER_BASE,
} from './width_tables.js';

export { UNICODE_VERSION, CRATE_VERSION } from './width_tables.js';

const LIGATURE_TRANSPARENT_MASK = 0b0010_0000_0000_0000;

// WidthInfo
const DEFAULT = 0;
const LINE_FEED = 0b0000000000000001;
const EMOJI_MODIFIER = 0b0000000000000010;
const REGIONAL_INDICATOR = 0b0000000000000011;
const SEVERAL_REGIONAL_INDICATOR = 0b0000000000000100;
const EMOJI_PRESENTATION = 0b0000000000000101;
const ZWJ_EMOJI_PRESENTATION = 0b0001000000000110;
const VS16_ZWJ_EMOJI_PRESENTATION = 0b1001000000000110;
const KEYCAP_ZWJ_EMOJI_PRESENTATION = 0b0001000000000111;
const VS16_KEYCAP_ZWJ_EMOJI_PRESENTATION = 0b1001000000000111;
const REGIONAL_INDICATOR_ZWJ_PRESENTATION = 0b0000000000001001;
const EVEN_REGIONAL_INDICATOR_ZWJ_PRESENTATION = 0b0000000000001010;
const ODD_REGIONAL_INDICATOR_ZWJ_PRESENTATION = 0b0000000000001011;
const TAG_END_ZWJ_EMOJI_PRESENTATION = 0b0000000000010000;
const TAG_D1_END_ZWJ_EMOJI_PRESENTATION = 0b0000000000010001;
const TAG_D2_END_ZWJ_EMOJI_PRESENTATION = 0b0000000000010010;
const TAG_D3_END_ZWJ_EMOJI_PRESENTATION = 0b0000000000010011;
const TAG_A1_END_ZWJ_EMOJI_PRESENTATION = 0b0000000000011001;
const TAG_A2_END_ZWJ_EMOJI_PRESENTATION = 0b0000000000011010;
const TAG_A3_END_ZWJ_EMOJI_PRESENTATION = 0b0000000000011011;
const TAG_A4_END_ZWJ_EMOJI_PRESENTATION = 0b0000000000011100;
const TAG_A5_END_ZWJ_EMOJI_PRESENTATION = 0b0000000000011101;
const TAG_A6_END_ZWJ_EMOJI_PRESENTATION = 0b0000000000011110;
const KIRAT_RAI_VOWEL_SIGN_E = 0b0000000000100000;
const KIRAT_RAI_VOWEL_SIGN_AI = 0b0000000000100001;
const VARIATION_SELECTOR_1_2_OR_3 = 0b0000001000000000;
const VARIATION_SELECTOR_15 = 0b0100000000000000;
const VARIATION_SELECTOR_16 = 0b1000000000000000;
const JOINING_GROUP_ALEF = 0b0011000011111111;
const HEBREW_LETTER_LAMED = 0b0011100000000000;
const ZWJ_HEBREW_LETTER_LAMED = 0b0011110000000000;
const BUGINESE_LETTER_YA = 0b0011100000000001;
const ZWJ_BUGINESE_LETTER_YA = 0b0011110000000001;
const BUGINESE_VOWEL_SIGN_I_ZWJ_LETTER_YA = 0b0011110000000010;
const TIFINAGH_CONSONANT = 0b0011100000000011;
const ZWJ_TIFINAGH_CONSONANT = 0b0011110000000011;
const TIFINAGH_JOINER_CONSONANT = 0b0011110000000100;
const LISU_TONE_LETTER_MYA_NA_JEU = 0b0011110000000101;
const OLD_TURKIC_LETTER_ORKHON_I = 0b0011100000000110;
const ZWJ_OLD_TURKIC_LETTER_ORKHON_I = 0b0011110000000110;
const KHMER_COENG_ELIGIBLE_LETTER = 0b0011110000000111;

const U16 = 0xFFFF;
const isLigatureTransparentInfo = i => (i & 0b0000_1000_0000_0000) === 0b0000_1000_0000_0000;
const setZwjBit = i => i | 0b0000_0100_0000_0000;
const isEmojiPresentation = i => (i & VARIATION_SELECTOR_16) === VARIATION_SELECTOR_16;
const isZwjEmojiPresentation = i => (i & 0b1011_0000_0000_0000) === 0b1001_0000_0000_0000;
function setEmojiPresentation(i) {
  if ((i & LIGATURE_TRANSPARENT_MASK) === LIGATURE_TRANSPARENT_MASK
      || (i & 0b1001_0000_0000_0000) === 0b0001_0000_0000_0000) {
    return (i | (VARIATION_SELECTOR_16 & ~VARIATION_SELECTOR_15 & ~VARIATION_SELECTOR_1_2_OR_3)) & U16;
  }
  return VARIATION_SELECTOR_16;
}
const unsetEmojiPresentation = i =>
  (i & LIGATURE_TRANSPARENT_MASK) === LIGATURE_TRANSPARENT_MASK ? i & ~VARIATION_SELECTOR_16 & U16 : DEFAULT;
const isTextPresentation = i => (i & VARIATION_SELECTOR_15) === VARIATION_SELECTOR_15;
const setTextPresentation = i =>
  (i & LIGATURE_TRANSPARENT_MASK) === LIGATURE_TRANSPARENT_MASK
    ? (i | (VARIATION_SELECTOR_15 & ~VARIATION_SELECTOR_16 & ~VARIATION_SELECTOR_1_2_OR_3)) & U16
    : VARIATION_SELECTOR_15;
const unsetTextPresentation = i => i & ~VARIATION_SELECTOR_15 & U16;
const isVs123 = i => (i & VARIATION_SELECTOR_1_2_OR_3) === VARIATION_SELECTOR_1_2_OR_3;
const setVs123 = i =>
  (i & LIGATURE_TRANSPARENT_MASK) === LIGATURE_TRANSPARENT_MASK
    ? (i | (VARIATION_SELECTOR_1_2_OR_3 & ~VARIATION_SELECTOR_15 & ~VARIATION_SELECTOR_16)) & U16
    : VARIATION_SELECTOR_1_2_OR_3;
const unsetVs123 = i => i & ~VARIATION_SELECTOR_1_2_OR_3 & U16;

/** `lookup_width`: [width, WidthInfo] of one code point. */
function lookupWidth(cp) {
  const t1 = WIDTH_ROOT[cp >> 13];
  const t2 = WIDTH_MIDDLE[t1 * 64 + ((cp >> 7) & 0x3F)];
  const packed = WIDTH_LEAVES[t2 * 32 + ((cp >> 2) & 0x1F)];
  const width = (packed >> (2 * (cp & 0b11))) & 0b11;
  if (width < 3) return [width, DEFAULT];
  if (cp === 0xA) return [1, LINE_FEED];
  if (cp === 0x5DC) return [1, HEBREW_LETTER_LAMED];
  if (cp >= 0x622 && cp <= 0x882) return [1, JOINING_GROUP_ALEF];
  if (cp >= 0x1780 && cp <= 0x17AF) return [1, KHMER_COENG_ELIGIBLE_LETTER];
  if (cp === 0x17D8) return [3, DEFAULT];
  if (cp === 0x1A10) return [1, BUGINESE_LETTER_YA];
  if (cp >= 0x2D31 && cp <= 0x2D6F) return [1, TIFINAGH_CONSONANT];
  if (cp >= 0xA4FC && cp <= 0xA4FD) return [1, LISU_TONE_LETTER_MYA_NA_JEU];
  if (cp === 0xFE01) return [0, VARIATION_SELECTOR_1_2_OR_3];
  if (cp === 0xFE0E) return [0, VARIATION_SELECTOR_15];
  if (cp === 0xFE0F) return [0, VARIATION_SELECTOR_16];
  if (cp === 0x10C03) return [1, OLD_TURKIC_LETTER_ORKHON_I];
  if (cp === 0x16D67) return [1, KIRAT_RAI_VOWEL_SIGN_E];
  if (cp === 0x16D68) return [1, KIRAT_RAI_VOWEL_SIGN_AI];
  if (cp >= 0x1F1E6 && cp <= 0x1F1FF) return [1, REGIONAL_INDICATOR];
  if (cp >= 0x1F3FB && cp <= 0x1F3FF) return [2, EMOJI_MODIFIER];
  return [2, EMOJI_PRESENTATION];
}

const inRanges = (x, rs) => {
  let lo = 0, hi = rs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (x < rs[mid][0]) hi = mid - 1;
    else if (x > rs[mid][1]) lo = mid + 1;
    else return true;
  }
  return false;
};

function isTransparentZeroWidth(cp) {
  if (lookupWidth(cp)[0] !== 0) return false;
  return !inRanges(cp, NON_TRANSPARENT_ZERO_WIDTHS);
}

function isLigatureTransparent(cp) {
  return cp === 0x34F || (cp >= 0x17B4 && cp <= 0x17B5) || (cp >= 0x180B && cp <= 0x180D)
    || cp === 0x180F || cp === 0x200D || (cp >= 0xFE00 && cp <= 0xFE0F) || (cp >= 0xE0100 && cp <= 0xE01EF);
}

function startsEmojiPresentationSeq(cp) {
  const leaf = EMOJI_PRESENTATION_INDEX.get(cp >> 10);
  if (leaf === undefined) return false;
  const byte = EMOJI_PRESENTATION_LEAVES[leaf * 128 + ((cp >> 3) & 0x7F)];
  return ((byte >> (cp & 7)) & 1) === 1;
}

function startsNonIdeographicTextPresentationSeq(cp) {
  const leaf = TEXT_PRESENTATION.get(cp >> 8);
  return leaf !== undefined && inRanges(cp & 0xFF, leaf);
}

function isEmojiModifierBase(cp) {
  const leaf = EMOJI_MODIFIER_BASE.get(cp >> 8);
  return leaf !== undefined && inRanges(cp & 0xFF, leaf);
}

const isRI = cp => cp >= 0x1F1E6 && cp <= 0x1F1FF;
const isTagLetter = cp => cp >= 0xE0061 && cp <= 0xE007A;
const isTagDigit = cp => cp >= 0xE0030 && cp <= 0xE0039;
const isTifinaghConsonant = cp => (cp >= 0x2D31 && cp <= 0x2D65) || cp === 0x2D6F;

/** `width_in_str`: [width to add, the state for the character before]. */
function widthInStr(cp, next) {
  if (isEmojiPresentation(next)) {
    if (startsEmojiPresentationSeq(cp)) {
      return [isZwjEmojiPresentation(next) ? 0 : 2, EMOJI_PRESENTATION];
    }
    next = unsetEmojiPresentation(next);
  }
  if (cp <= 0xA0) {
    if (cp === 0x0A) return [1, LINE_FEED];
    if (cp === 0x0D && next === LINE_FEED) return [0, DEFAULT];
    return [1, DEFAULT];
  }
  if (next !== DEFAULT) {
    if (cp === 0xFE0F) return [0, setEmojiPresentation(next)];
    if (cp === 0xFE01) return [0, setVs123(next)];
    if (cp === 0xFE0E) return [0, setTextPresentation(next)];
    if (isTextPresentation(next)) {
      if (startsNonIdeographicTextPresentationSeq(cp)) return [1, DEFAULT];
      next = unsetTextPresentation(next);
    } else if (isVs123(next)) {
      if (cp === 0x2018 || cp === 0x2019 || cp === 0x201C || cp === 0x201D) return [2, DEFAULT];
      next = unsetVs123(next);
    }
    if (isLigatureTransparentInfo(next)) {
      if (cp === 0x200D) return [0, setZwjBit(next)];
      if (isLigatureTransparent(cp)) return [0, next];
    }

    switch (next) {
      // Arabic Lam-Alef ligature
      case JOINING_GROUP_ALEF:
        if (cp === 0x644 || (cp >= 0x6B5 && cp <= 0x6B8) || cp === 0x76A || cp === 0x8A6 || cp === 0x8C7) return [0, DEFAULT];
        if (isTransparentZeroWidth(cp)) return [0, JOINING_GROUP_ALEF];
        break;
      // Hebrew Alef-ZWJ-Lamed ligature
      case ZWJ_HEBREW_LETTER_LAMED:
        if (cp === 0x05D0) return [0, DEFAULT];
        break;
      // Khmer coeng signs
      case KHMER_COENG_ELIGIBLE_LETTER:
        if (cp === 0x17D2) return [-1, DEFAULT];
        break;
      // Buginese <a, -i> ZWJ ya ligature
      case ZWJ_BUGINESE_LETTER_YA:
        if (cp === 0x1A17) return [0, BUGINESE_VOWEL_SIGN_I_ZWJ_LETTER_YA];
        break;
      case BUGINESE_VOWEL_SIGN_I_ZWJ_LETTER_YA:
        if (cp === 0x1A15) return [0, DEFAULT];
        break;
      // Tifinagh bi-consonants
      case TIFINAGH_CONSONANT:
        if (cp === 0x2D7F) return [1, TIFINAGH_JOINER_CONSONANT];
        break;
      case ZWJ_TIFINAGH_CONSONANT:
        if (cp === 0x2D7F) return [1, TIFINAGH_JOINER_CONSONANT];
        if (isTifinaghConsonant(cp)) return [0, DEFAULT];
        break;
      case TIFINAGH_JOINER_CONSONANT:
        if (isTifinaghConsonant(cp)) return [-1, DEFAULT];
        break;
      // Lisu tone letter combinations
      case LISU_TONE_LETTER_MYA_NA_JEU:
        if (cp >= 0xA4F8 && cp <= 0xA4FB) return [0, DEFAULT];
        break;
      // Old Turkic ligature
      case ZWJ_OLD_TURKIC_LETTER_ORKHON_I:
        if (cp === 0x10C32) return [0, DEFAULT];
        break;
      // Emoji modifier, then ZWJ emoji
      case EMOJI_MODIFIER:
        if (isEmojiModifierBase(cp)) return [0, EMOJI_PRESENTATION];
        if (cp === 0x200D) return [0, ZWJ_EMOJI_PRESENTATION];
        break;
      // Regional indicator
      case REGIONAL_INDICATOR:
        if (isRI(cp)) return [1, SEVERAL_REGIONAL_INDICATOR];
        break;
      case SEVERAL_REGIONAL_INDICATOR:
        if (isRI(cp)) return [1, SEVERAL_REGIONAL_INDICATOR];
        if (cp === 0x200D) return [0, ZWJ_EMOJI_PRESENTATION];
        break;
      case EMOJI_PRESENTATION:
        if (cp === 0x200D) return [0, ZWJ_EMOJI_PRESENTATION];
        break;
      case EVEN_REGIONAL_INDICATOR_ZWJ_PRESENTATION:
        if (cp === 0x200D) return [0, ZWJ_EMOJI_PRESENTATION];
        if (isRI(cp)) return [3, ODD_REGIONAL_INDICATOR_ZWJ_PRESENTATION];
        break;
      case ODD_REGIONAL_INDICATOR_ZWJ_PRESENTATION:
        if (cp === 0x200D) return [0, ZWJ_EMOJI_PRESENTATION];
        if (isRI(cp)) return [-1, EVEN_REGIONAL_INDICATOR_ZWJ_PRESENTATION];
        break;
      case ZWJ_EMOJI_PRESENTATION:
        if (cp === 0x20E3) return [0, KEYCAP_ZWJ_EMOJI_PRESENTATION];
        if (isRI(cp)) return [1, REGIONAL_INDICATOR_ZWJ_PRESENTATION];
        if (cp >= 0x1F3FB && cp <= 0x1F3FF) return [0, EMOJI_MODIFIER];
        if (cp === 0xE007F) return [0, TAG_END_ZWJ_EMOJI_PRESENTATION];
        if (lookupWidth(cp)[1] === EMOJI_PRESENTATION) return [0, EMOJI_PRESENTATION];
        break;
      case VS16_ZWJ_EMOJI_PRESENTATION:
        if (startsEmojiPresentationSeq(cp)) return [0, EMOJI_PRESENTATION];
        break;
      case VS16_KEYCAP_ZWJ_EMOJI_PRESENTATION:
        if ((cp >= 0x30 && cp <= 0x39) || cp === 0x23 || cp === 0x2A) return [0, EMOJI_PRESENTATION];
        break;
      case REGIONAL_INDICATOR_ZWJ_PRESENTATION:
        if (isRI(cp)) return [-1, EVEN_REGIONAL_INDICATOR_ZWJ_PRESENTATION];
        break;
      case TAG_END_ZWJ_EMOJI_PRESENTATION:
        if (isTagLetter(cp)) return [0, TAG_A1_END_ZWJ_EMOJI_PRESENTATION];
        if (isTagDigit(cp)) return [0, TAG_D1_END_ZWJ_EMOJI_PRESENTATION];
        break;
      case TAG_A1_END_ZWJ_EMOJI_PRESENTATION:
        if (isTagLetter(cp)) return [0, TAG_A2_END_ZWJ_EMOJI_PRESENTATION];
        if (isTagDigit(cp)) return [0, TAG_D1_END_ZWJ_EMOJI_PRESENTATION];
        break;
      case TAG_A2_END_ZWJ_EMOJI_PRESENTATION:
        if (isTagLetter(cp)) return [0, TAG_A3_END_ZWJ_EMOJI_PRESENTATION];
        if (isTagDigit(cp)) return [0, TAG_D1_END_ZWJ_EMOJI_PRESENTATION];
        break;
      case TAG_A3_END_ZWJ_EMOJI_PRESENTATION:
        if (isTagLetter(cp)) return [0, TAG_A4_END_ZWJ_EMOJI_PRESENTATION];
        if (isTagDigit(cp)) return [0, TAG_D1_END_ZWJ_EMOJI_PRESENTATION];
        if (cp === 0x1F3F4) return [0, EMOJI_PRESENTATION];
        break;
      case TAG_A4_END_ZWJ_EMOJI_PRESENTATION:
        if (isTagLetter(cp)) return [0, TAG_A5_END_ZWJ_EMOJI_PRESENTATION];
        if (isTagDigit(cp)) return [0, TAG_D1_END_ZWJ_EMOJI_PRESENTATION];
        if (cp === 0x1F3F4) return [0, EMOJI_PRESENTATION];
        break;
      case TAG_A5_END_ZWJ_EMOJI_PRESENTATION:
        if (isTagLetter(cp)) return [0, TAG_A6_END_ZWJ_EMOJI_PRESENTATION];
        if (cp === 0x1F3F4) return [0, EMOJI_PRESENTATION];
        break;
      case TAG_A6_END_ZWJ_EMOJI_PRESENTATION:
        if (cp === 0x1F3F4) return [0, EMOJI_PRESENTATION];
        break;
      case TAG_D1_END_ZWJ_EMOJI_PRESENTATION:
        if (isTagDigit(cp)) return [0, TAG_D2_END_ZWJ_EMOJI_PRESENTATION];
        break;
      case TAG_D2_END_ZWJ_EMOJI_PRESENTATION:
        if (isTagDigit(cp)) return [0, TAG_D3_END_ZWJ_EMOJI_PRESENTATION];
        break;
      case TAG_D3_END_ZWJ_EMOJI_PRESENTATION:
        if (cp === 0x1F3F4) return [0, EMOJI_PRESENTATION];
        break;
      case KIRAT_RAI_VOWEL_SIGN_E:
        if (cp === 0x16D63) return [0, DEFAULT];
        if (cp === 0x16D67) return [0, KIRAT_RAI_VOWEL_SIGN_AI];
        if (cp === 0x16D68) return [1, KIRAT_RAI_VOWEL_SIGN_E];
        if (cp === 0x16D69) return [0, DEFAULT];
        break;
      case KIRAT_RAI_VOWEL_SIGN_AI:
        if (cp === 0x16D63) return [0, DEFAULT];
        break;
    }
  }
  return lookupWidth(cp);
}

/** `UnicodeWidthStr::width`: the columns of a text, walked from its end. */
export function strWidth(s) {
  const cps = [];
  for (const ch of s) cps.push(ch.codePointAt(0));
  let sum = 0, next = DEFAULT;
  for (let k = cps.length - 1; k >= 0; k--) {
    const [add, info] = widthInStr(cps[k], next);
    sum += add;
    next = info;
  }
  return sum;
}

/** `UnicodeWidthChar::width(c).unwrap_or(0)`: a control character is 0. */
export function charWidth(cp) {
  if (cp < 0x7F) return cp >= 0x20 ? 1 : 0;
  if (cp >= 0xA0) return lookupWidth(cp)[0];
  return 0;
}
