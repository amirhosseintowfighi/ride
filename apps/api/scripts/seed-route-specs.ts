/**
 * The curated seed routes: which real towns each one connects, in order. The line between them is
 * NOT written here; build-seed-routes.ts follows OpenStreetMap roads (D-054). `near` only picks the
 * right town when a name exists more than once.
 *
 * Left out on purpose: Shemshak-Dizin. The top of the pass is a dirt track in OpenStreetMap.
 */
export interface RouteSpec {
  slug: string;
  title: string;
  /** only what the map itself shows: towns, passes, which road. No claims about its condition. */
  summary: string;
  tags: string[];
  points: { name: string; near: [lat: number, lon: number] }[];
}

export const ROUTES: RouteSpec[] = [
  {
    slug: 'chalus-road',
    title: 'جاده‌ی چالوس',
    summary:
      'از کرج تا چالوس، از کنار آسارا، گچسر و مرزن‌آباد. از البرز رد می‌شود و به دریا می‌رسد.',
    tags: ['mountain', 'curves', 'sea'],
    points: [
      { name: 'کرج', near: [35.83, 50.99] },
      { name: 'آسارا', near: [36.037, 51.195] },
      { name: 'گچسر', near: [36.11, 51.33] },
      { name: 'مرزن آباد', near: [36.454, 51.3] },
      { name: 'چالوس', near: [36.655, 51.42] },
    ],
  },
  {
    slug: 'haraz-road',
    title: 'جاده‌ی هراز',
    summary: 'از رودهن تا آمل، از کنار پلور و رینه. جاده از شرق دماوند می‌گذرد.',
    tags: ['mountain', 'curves'],
    points: [
      { name: 'رودهن', near: [35.738, 51.905] },
      { name: 'پلور', near: [35.85, 52.06] },
      { name: 'آمل', near: [36.47, 52.35] },
    ],
  },
  {
    slug: 'firuzkuh-qaemshahr',
    title: 'فیروزکوه به قائم‌شهر',
    summary: 'از فیروزکوه تا قائم‌شهر، از کنار پل سفید و زیراب.',
    tags: ['mountain', 'forest'],
    points: [
      { name: 'فیروزکوه', near: [35.757, 52.774] },
      { name: 'پل سفید', near: [36.118, 53.055] },
      { name: 'زیرآب', near: [36.18, 52.97] },
      { name: 'قائم‌شهر', near: [36.463, 52.86] },
    ],
  },
  {
    slug: 'fuman-masuleh',
    title: 'فومن به ماسوله',
    summary: 'از فومن تا ماسوله، از کنار ماکلوان. از جلگه‌ی گیلان به کوه می‌رسد.',
    tags: ['forest', 'mountain', 'history'],
    points: [
      { name: 'فومن', near: [37.224, 49.312] },
      { name: 'ماکلوان', near: [37.19, 49.18] },
      { name: 'ماسوله', near: [37.155, 48.99] },
    ],
  },
  {
    slug: 'asalem-khalkhal',
    title: 'اسالم به خلخال',
    summary: 'از اسالم در تالش تا خلخال در استان اردبیل. از نزدیک دریا به ارتفاعات تالش می‌رود.',
    tags: ['forest', 'mountain', 'curves'],
    points: [
      { name: 'اسالم', near: [37.73, 48.95] },
      { name: 'خلخال', near: [37.62, 48.53] },
    ],
  },
  {
    slug: 'heyran-pass',
    title: 'گردنه‌ی حیران',
    summary: 'از آستارا تا اردبیل، از گردنه‌ی حیران.',
    tags: ['forest', 'mountain', 'curves'],
    points: [
      { name: 'آستارا', near: [38.43, 48.87] },
      { name: 'اردبیل', near: [38.25, 48.3] },
    ],
  },
  {
    slug: 'kelardasht-abbasabad',
    title: 'کلاردشت به عباس‌آباد',
    summary: 'از کلاردشت تا عباس‌آباد، جاده‌ی جنگلی به طرف دریا.',
    tags: ['forest', 'curves', 'sea'],
    points: [
      { name: 'کلاردشت', near: [36.5, 51.15] },
      { name: 'عباس‌آباد', near: [36.72, 51.11] },
    ],
  },
  {
    slug: 'qazvin-alamut',
    title: 'قزوین به الموت',
    summary: 'از قزوین تا معلم‌کلایه، مرکز الموت، از کنار رجایی‌دشت.',
    tags: ['mountain', 'curves', 'history'],
    points: [
      { name: 'قزوین', near: [36.27, 50.0] },
      { name: 'رجایی‌دشت', near: [36.45, 50.25] },
      { name: 'معلم‌کلایه', near: [36.45, 50.48] },
    ],
  },
  {
    slug: 'ramsar-javaherdeh',
    title: 'رامسر به جواهرده',
    summary: 'از رامسر تا جواهرده، از ساحل تا کوه.',
    tags: ['forest', 'mountain', 'curves'],
    points: [
      { name: 'رامسر', near: [36.92, 50.65] },
      { name: 'جواهرده', near: [36.856, 50.48] },
    ],
  },
  {
    slug: 'siahkal-deylaman',
    title: 'سیاهکل به دیلمان',
    summary: 'از سیاهکل تا دیلمان، از جنگل‌های گیلان به کوهپایه‌های دیلمان.',
    tags: ['forest', 'mountain', 'curves'],
    points: [
      { name: 'سیاهکل', near: [37.153, 49.871] },
      { name: 'دیلمان', near: [36.89, 49.905] },
    ],
  },
];
