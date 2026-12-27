# Offline session (v1 requirement, D-029)

**Rule:** a rider with a stored session is never sent to the sign-in screen for being out of coverage. Only an explicit refusal from the API ends a session.

## States

| State       | Entered when                                                                                                                          | What the rider gets  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `booting`   | app launch                                                                                                                            | splash               |
| `signedOut` | no refresh token stored, or `POST /auth/refresh` answered **401/403** (expired, revoked or reused)                                    | sign-in              |
| `online`    | refresh succeeded in this run and `/me` loaded                                                                                        | everything           |
| `offline`   | a refresh token is stored, but the API couldn't be reached (network error, timeout or **5xx**), or `/me` failed right after a refresh | limited offline mode |

```
booting ──refresh ok──▶ online ◀──reconcile ok── offline
   │  └─unreachable──────────────────────────────▶ offline
   └─none/rejected─▶ signedOut ◀──rejected───── offline / online
online ──request hits network error──▶ offline
```

`ApiClient.refresh()` returns `ok | none | rejected | unreachable` and never throws (`apps/mobile/src/api/client.ts`). `reconcileSession()` (`apps/mobile/src/session/session.ts`) maps that to a state. Jest tests cover every transition.

## Offline mode

- **Available (as each feature lands):** map with downloaded province packs, saved trips and trip packs, POI and settlement search in packs, ride recording, fuel log, hazard and SOS reports. All of these read from the on-device database and write to the outbox.
- **Not available:** anything that needs the server right now: profile and garage edits, planning a new route (D-008: «مسیر تازه آفلاین ممکن نیست» and the leg is queued), and sign-out.
  Sign-out is hidden offline on purpose: it would leave the rider with no session until they're back in coverage, and the server-side revoke couldn't be sent.
- The access token isn't needed offline. Nothing that works offline calls the API.

## Reconciling when connectivity returns

- **Trigger:** while `offline`, the root layout retries `reconcileSession()` every 30 s and whenever the app returns to the foreground. A connectivity listener (`@react-native-community/netinfo`) would make this immediate. It isn't in the approved stack, so I'll ask before adding it.
- **Order once `online`:** invalidate cached queries → flush the outbox (oldest first, idempotent client-generated ids) → plan queued legs.
- **If the API rejects the session after an offline stretch:** go to `signedOut`, but **keep the outbox and on-device data**, tagged with the user id. After the next sign-in:
  - same user: the outbox flushes;
  - different user: the old user's queue stays on the device, untouched, and is never sent under the new account. A later milestone decides when to purge it.
- Refresh tokens last 30 days (`REFRESH_TOKEN_TTL_DAYS`) and rotate on every successful refresh, so a rider is only signed out after more than 30 days without coverage, or after a revoke.

## Data placement

- **Refresh token:** `expo-secure-store` only (owner instruction). The access token stays in memory.
- **Cached profile, bikes, trips and outbox:** the on-device SQLite database (op-sqlite). Profile and bikes are cached since M2b (`src/session/accountCache.ts`, wiped on sign-out). Trips and the outbox arrive with their features.

## Not done yet (tracked)

1. Cache trips in SQLite with trip planning (M3). Profile and bikes are done (M2b).
2. Outbox and flush-on-reconcile (with ride recording, M4/M5).
3. NetInfo-triggered reconcile, pending dependency approval.
4. Device check: airplane-mode launch lands in offline mode (`docs/manual-tests/M1.md` item 14, updated).
