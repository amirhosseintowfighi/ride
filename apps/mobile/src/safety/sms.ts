import { toPersianDigits } from '@ride/shared';
import * as SMS from 'expo-sms';

/** Opens the phone's SMS app with everything filled in; the rider presses send (D-010). */
export interface SmsComposer {
  /** false: this device can't send SMS */
  open(phones: string[], message: string): Promise<boolean>;
}
export const smsComposer: SmsComposer = {
  async open(phones, message) {
    if (!(await SMS.isAvailableAsync())) return false;
    await SMS.sendSMSAsync(phones, message);
    return true;
  },
};

export interface Place {
  lat: number;
  lon: number;
  /** ms */
  t: number;
  accuracyM: number | null;
}

const minutesAgo = (p: Place, now: number) => Math.floor((now - p.t) / 60_000);

/**
 * Plain numbers with Latin digits, so they can be pasted into any map app. Short on purpose: long
 * Persian messages are split into many parts, and each part needs signal.
 */
export function sosMessage(name: string | null, place: Place | null, now = Date.now()): string {
  const who = name ? `${name} هستم. ` : '';
  if (!place) return `${who}کمک لازم دارم. گوشی‌ام جای من را پیدا نکرد. زنگ بزن.`;
  const age = minutesAgo(place, now);
  const when = age >= 2 ? ` (${toPersianDigits(age)} دقیقه پیش)` : '';
  return `${who}کمک لازم دارم. جای من${when}:\n${place.lat.toFixed(5)},${place.lon.toFixed(5)}`;
}
