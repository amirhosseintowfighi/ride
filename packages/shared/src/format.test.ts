import { describe, expect, it } from 'vitest';
import { openingHoursFa } from './format';

describe('openingHoursFa', () => {
  it.each([
    ['24/7', ['شبانه‌روزی']],
    ['08:00-20:00', ['هر روز: ۰۸:۰۰ تا ۲۰:۰۰']],
    [
      'Sa-We 08:00-13:00,16:00-20:00; Th 08:00-13:00; Fr off',
      [
        'شنبه تا چهارشنبه: ۰۸:۰۰ تا ۱۳:۰۰ و ۱۶:۰۰ تا ۲۰:۰۰',
        'پنجشنبه: ۰۸:۰۰ تا ۱۳:۰۰',
        'جمعه: تعطیل',
      ],
    ],
    ['Mo,We 09:00-17:00', ['دوشنبه، چهارشنبه: ۰۹:۰۰ تا ۱۷:۰۰']],
  ])('%s', (raw, fa) => expect(openingHoursFa(raw)).toEqual(fa));

  it.each(['sunrise-sunset', 'Mo-Fr', 'Apr-Oct: 08:00-20:00', 'Xx 08:00-10:00', '', 'از ۸ تا ۱۲'])(
    'gives up on %j',
    (raw) => expect(openingHoursFa(raw)).toBeNull(),
  );
});
