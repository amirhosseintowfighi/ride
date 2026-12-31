# Tests that failed without a reason

A test that fails once and passes the next time goes into this list, with what is known. We don't add retries, skip it or loosen it. It leaves the "open" part only when the cause is found and the same number of repeats is clean.

## Open

None.

## Explained

| Test | Seen | Cause | Fix | Repeats |
| --- | --- | --- | --- | --- |
| web `sponsorship.spec.ts`, last line: the browser logged `Error` | W7, once in about ten runs, only where a base map is built (never in CI) | A real fault: the map asks twice for the same tile at the same moment, and Chrome's cache breaks one answer off. Without our map, 28 of 240 such answers were cut short; 0 of 120 when each piece is asked for once | Identical requests share one download (`packages/webmap/src/tiles.ts`, with tests) | before: 10 of 60 failed; after: 0 of 60 |
| admin `business.spec.ts`: a business is not on the last page | W8, twice, only in a local database full of earlier runs | Two faults of the test: it looked at the page before, right after a tap on a link, and it gave up after 20 pages | It waits for the address first and goes on to the end | in the same database, with 50 waiting and 484 approved: 4 of 4 clean |
| API `account.itest.ts`: five tests answer `not_found` | once, on `main` after W8 (run 52773613882); the same code was green on its branch | A fault of the test: it reviewed "the first place in the database". Ids are random, so now and then that was a place of another test file, deleted when that file ended | It has a place of its own; the motorcycle model in this file and in `web.itest.ts` is a seeded one | forced by hand: before, 6 of 11 failed with the same message; after, 0 of 11 |
| emulator, layout check on the ride screens: overlap with «Require cycle: …/geo/src/in…» | D4, once (run of commit 0501c25); D4 had not touched the app | A real fault: two pairs of files loaded each other (`packages/geo`, `AppContext` and `ads/sponsors`). React Native shows a notice about that for some seconds in development builds, and this time it was still there when the check looked. Released builds have no such notice | The files are split; `cycles.test.ts` in the app refuses new circles | the notice can't appear without a circle; the test found both circles before the fix |
| emulator, `fuel-filter`: 66 fuel pixels left with the filter off | D4, once (run of commit 59e8821) | A fault of the test: every place has the same colour, so it hides the other categories first, with exactly three swipes along the chips. On a slow emulator these ended before the last chip, and one camp stayed on the map | It swipes until the last chip is hidden, and says so if it never comes | the photograph shows the camp; the five good runs before had all hidden it |
| emulator, `frames-compare-gallery`: 613 ms here, 550 ms on `main` | M9, once (run of commit d1d2a15); the app's code was the same as in the run before, which had measured 504 and 508 ms | Too few measurements: the emulator draws this page so slowly that a round has about 28 frames, and rounds of the same code lie between 348 and 717 ms. Drawing six and six at random from our last seven runs crosses the limit of 10% in 4 of 100 cases | Eighteen rounds of each version instead of six, the limit stays. The same calculation: 0.3 of 100, and a page that is really 25% slower is found more reliably (99.9 instead of 97.6 of 100) | calculated, not repeated on the emulator: that would take some 300 runs |

Ruled out for the first one: ports (the suite uses 4101 and 3201 and refuses to start if they are taken; the server on 3277 was an old screenshot script and isn't in the repository) and data shared between tests.

## Repeat a test

```bash
cd apps/web && npx playwright test --trace off --repeat-each=20 sponsorship
```

Staff sign in once per run, so repeats don't wait for SMS codes. The limits per address still count: with more than about 18 repeats in an hour, clear the keys `rl:*` in the local Redis while it runs. A test about these limits fails while you do that.
