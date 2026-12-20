import { toLatinDigits } from './digits';

const ZWNJ = '\u200c';

/**
 * Normalise Persian/Arabic text for *search and comparison only* (never for display).
 * - Arabic Yeh/Alef Maksura → Persian Yeh, Arabic Kaf → Persian Keheh, Teh Marbuta → Heh
 * - Alef variants (آ أ إ ٱ) → ا, ؤ → و, ئ → ی   (so «آبعلی» matches «ابعلی»)
 * - strips harakat/diacritics, tatweel, and bidi control marks
 * - ZWNJ → space, collapses whitespace, Persian/Arabic digits → Latin, Latin lowercased
 */
export function normalizeFa(input: string): string {
  return toLatinDigits(input)
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[آأإٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ی')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/\u0640/g, '')
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replaceAll(ZWNJ, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
