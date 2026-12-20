import { toPersianDigits } from '../digits';
import { en } from './en';
import { fa, type MessageKey } from './fa';

export type Locale = 'fa' | 'en';
export { fa, en, type MessageKey };

const dictionaries: Record<Locale, Partial<Record<MessageKey, string>>> = { fa, en };

/**
 * Translate with {placeholder} interpolation. In `fa`, numeric params are rendered with
 * Persian digits; pass pre-formatted strings (e.g. formatNumberFa) for decimals/grouping.
 */
export function t(
  key: MessageKey,
  params: Record<string, string | number> = {},
  locale: Locale = 'fa',
): string {
  const template = dictionaries[locale][key] ?? fa[key];
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const v = params[name];
    if (v === undefined) return `{${name}}`;
    return locale === 'fa' && typeof v === 'number' ? toPersianDigits(v) : String(v);
  });
}

export function isRtl(locale: Locale): boolean {
  return locale === 'fa';
}
