import type { Ad, AdSlot } from '@ride/shared';

/**
 * An ad network. It is asked by our server, with the name of the slot and nothing else: no rider,
 * no phone, no address, no position. A network that can only work with more than that, or only
 * through a library inside the app, needs a new decision first (D-056, docs/DATA-SAFETY.md).
 */
export interface AdsProvider {
  readonly name: string;
  fill(slot: AdSlot): Promise<Omit<Ad, 'id'> | null>;
}

/** For development: says itself that it is not a real ad. Refused in production. */
export class MockAdsProvider implements AdsProvider {
  readonly name = 'mock';
  async fill(_slot: AdSlot) {
    return {
      advertiser: 'آگهی نمونه',
      title: 'جای یک تبلیغ',
      body: 'این آگهی واقعی نیست و فقط برای آزمایش است.',
      url: 'https://example.com/',
      sample: true,
    };
  }
}

/** No network: only the ads sold directly in the admin. */
export class NoAdsProvider implements AdsProvider {
  readonly name = 'none';
  async fill() {
    return null;
  }
}
