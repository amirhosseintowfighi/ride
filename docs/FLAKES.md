# Tests that failed without a reason

A test that fails once and passes the next time goes into this list, with what is known. We don't add retries, skip it or loosen it. It leaves the "open" part only when the cause is found and the same number of repeats is clean.

## Open

None.

## Explained

| Test | Seen | Cause | Fix | Repeats |
| --- | --- | --- | --- | --- |
| web `sponsorship.spec.ts`, last line: the browser logged `Error` | W7, once in about ten runs, only where a base map is built (never in CI) | A real fault: the map asks twice for the same tile at the same moment, and Chrome's cache breaks one answer off. Without our map, 28 of 240 such answers were cut short; 0 of 120 when each piece is asked for once | Identical requests share one download (`packages/webmap/src/tiles.ts`, with tests) | before: 10 of 60 failed; after: 0 of 60 |
| admin `business.spec.ts`: a business is not on the last page | W8, twice, only in a local database full of earlier runs | Two faults of the test: it looked at the page before, right after a tap on a link, and it gave up after 20 pages | It waits for the address first and goes on to the end | in the same database, with 50 waiting and 484 approved: 4 of 4 clean |

Ruled out for the first one: ports (the suite uses 4101 and 3201 and refuses to start if they are taken; the server on 3277 was an old screenshot script and isn't in the repository) and data shared between tests.

## Repeat a test

```bash
cd apps/web && npx playwright test --trace off --repeat-each=20 sponsorship
```

Staff sign in once per run, so repeats don't wait for SMS codes. The limits per address still count: with more than about 18 repeats in an hour, clear the keys `rl:*` in the local Redis while it runs. A test about these limits fails while you do that.
