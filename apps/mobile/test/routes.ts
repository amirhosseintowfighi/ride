import type { CuratedRoute } from '@ride/shared';

export const ROUTE_ID = '00000000-0000-4000-8000-00000000c001';
const PHOTO = '00000000-0000-4000-8000-00000000c0f1';

export const fakeRoute = (over: Partial<CuratedRoute> = {}): CuratedRoute => ({
  id: ROUTE_ID,
  slug: 'test-route',
  title: 'جاده‌ی آزمون',
  summary: 'از الف تا ب',
  tags: ['mountain', 'curves'],
  seasons: ['autumn'],
  premium: false,
  locked: false,
  source: 'seed',
  distanceM: 32_400,
  elevGainM: 900,
  maxAltitudeM: 931,
  minAltitudeM: 29,
  difficultyAuto: 4,
  difficultyOverride: null,
  difficultyBreakdown: [
    { key: 'curvature', value: 80, sub: 0.5, weight: 0.2 },
    { key: 'unpaved', value: null, sub: null, weight: 0.15 },
  ],
  rating: null,
  coverUrl: `/media/route-photos/${PHOTO}/thumb`,
  line: Array.from({ length: 30 }, (_, i) => [49 + i / 100, 37] as [number, number]),
  photos: [
    {
      id: PHOTO,
      caption: 'پیچ اول',
      thumbUrl: `/media/route-photos/${PHOTO}/thumb`,
      mediumUrl: `/media/route-photos/${PHOTO}/medium`,
      width: 1200,
      height: 800,
    },
  ],
  ...over,
});
