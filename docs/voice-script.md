# Voice script

**No recordings exist yet, so the voice is unverified.** The player is built (`expo-audio`, D-047). Putting a file with the right name into `apps/mobile/assets/voice/` and building the app is the only step; no code changes. Until then the app shows every line as text, and reads it aloud only on phones that have a Persian text-to-speech voice.

## For the speaker

- One file per row: 47 phrases and 38 number words. Say the words exactly as written, once.
- Calm and clear, a little slower than normal speech. It is heard inside a helmet, over wind.
- Phrases are played one after another: «پانصد متر دیگر» + «به راست بپیچید». End each one level, without a falling "full stop" tone. `then` («و بعد») and the number words should sound unfinished.
- Numbers are put together from parts: «صد» «و» «بیست» «و» «پنج».

## For the files

- Name: exactly as in the table, lower case. Format: AAC in `.m4a`, mono, 44.1 kHz, 64 kbit/s or more.
- Trim silence to at most 50 ms at both ends. Same loudness for all: about −16 LUFS, peaks below −1 dB.
- Put them in `apps/mobile/assets/voice/` and build the app. Adding files needs no code change. A line is played from recordings when every part of it has a file; until then that line falls back to text-to-speech or text. So a half-finished set is fine.

## Phrases

| File                  | Say exactly                        |
| --------------------- | ---------------------------------- |
| `in-2km.m4a`          | دو کیلومتر دیگر                    |
| `in-1km.m4a`          | یک کیلومتر دیگر                    |
| `in-500m.m4a`         | پانصد متر دیگر                     |
| `in-200m.m4a`         | دویست متر دیگر                     |
| `turn-right.m4a`      | به راست بپیچید                     |
| `turn-left.m4a`       | به چپ بپیچید                       |
| `slight-right.m4a`    | کمی به راست بروید                  |
| `slight-left.m4a`     | کمی به چپ بروید                    |
| `sharp-right.m4a`     | تند به راست بپیچید                 |
| `sharp-left.m4a`      | تند به چپ بپیچید                   |
| `uturn.m4a`           | دور بزنید                          |
| `straight.m4a`        | مستقیم بروید                       |
| `keep-right.m4a`      | سمت راست را بگیرید                 |
| `keep-left.m4a`       | سمت چپ را بگیرید                   |
| `merge.m4a`           | وارد جاده‌ی اصلی شوید              |
| `roundabout.m4a`      | وارد میدان شوید                    |
| `exit-1.m4a`          | از خروجی اول خارج شوید             |
| `exit-2.m4a`          | از خروجی دوم خارج شوید             |
| `exit-3.m4a`          | از خروجی سوم خارج شوید             |
| `exit-4.m4a`          | از خروجی چهارم خارج شوید           |
| `exit-5.m4a`          | از خروجی پنجم خارج شوید            |
| `exit-6.m4a`          | از خروجی ششم خارج شوید             |
| `check-map.m4a`       | مسیر را روی نقشه ببینید            |
| `then.m4a`            | و بعد                              |
| `stop-soon.m4a`       | به توقف می‌رسید                    |
| `stop-reached.m4a`    | به توقف رسیدید                     |
| `arrive-soon.m4a`     | به مقصد می‌رسید                    |
| `arrived.m4a`         | به مقصد رسیدید                     |
| `start.m4a`           | مسیریابی شروع شد                   |
| `continue.m4a`        | ادامه دهید                         |
| `km.m4a`              | کیلومتر                            |
| `m.m4a`               | متر                                |
| `go-to-route.m4a`     | به طرف مسیر بروید                  |
| `off-route.m4a`       | از مسیر خارج شدید                  |
| `wrong-way.m4a`       | خلاف جهت مسیر می‌روید              |
| `back-on-route.m4a`   | به مسیر برگشتید                    |
| `return-to-route.m4a` | به مسیر برگردید                    |
| `route-ahead.m4a`     | مسیر روبه‌روی شماست                |
| `route-right.m4a`     | مسیر سمت راست شماست                |
| `route-left.m4a`      | مسیر سمت چپ شماست                  |
| `route-behind.m4a`    | مسیر پشت سر شماست                  |
| `rerouting.m4a`       | مسیر جدید حساب می‌شود              |
| `rerouted.m4a`        | مسیر جدید آماده است                |
| `reroute-failed.m4a`  | مسیر جدید پیدا نشد                 |
| `reroute-offline.m4a` | مسیریابی جدید آفلاین در دسترس نیست |
| `gps-lost.m4a`        | موقعیت شما پیدا نیست               |
| `gps-found.m4a`       | موقعیت شما پیدا شد                 |

## Number words

| File         | Say exactly |
| ------------ | ----------- |
| `n-1.m4a`    | یک          |
| `n-2.m4a`    | دو          |
| `n-3.m4a`    | سه          |
| `n-4.m4a`    | چهار        |
| `n-5.m4a`    | پنج         |
| `n-6.m4a`    | شش          |
| `n-7.m4a`    | هفت         |
| `n-8.m4a`    | هشت         |
| `n-9.m4a`    | نه          |
| `n-10.m4a`   | ده          |
| `n-11.m4a`   | یازده       |
| `n-12.m4a`   | دوازده      |
| `n-13.m4a`   | سیزده       |
| `n-14.m4a`   | چهارده      |
| `n-15.m4a`   | پانزده      |
| `n-16.m4a`   | شانزده      |
| `n-17.m4a`   | هفده        |
| `n-18.m4a`   | هجده        |
| `n-19.m4a`   | نوزده       |
| `n-20.m4a`   | بیست        |
| `n-30.m4a`   | سی          |
| `n-40.m4a`   | چهل         |
| `n-50.m4a`   | پنجاه       |
| `n-60.m4a`   | شصت         |
| `n-70.m4a`   | هفتاد       |
| `n-80.m4a`   | هشتاد       |
| `n-90.m4a`   | نود         |
| `n-100.m4a`  | صد          |
| `n-200.m4a`  | دویست       |
| `n-300.m4a`  | سیصد        |
| `n-400.m4a`  | چهارصد      |
| `n-500.m4a`  | پانصد       |
| `n-600.m4a`  | ششصد        |
| `n-700.m4a`  | هفتصد       |
| `n-800.m4a`  | هشتصد       |
| `n-900.m4a`  | نهصد        |
| `n-1000.m4a` | هزار        |
| `n-and.m4a`  | و           |
