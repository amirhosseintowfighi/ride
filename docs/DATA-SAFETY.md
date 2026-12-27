# Data the app handles

For the store's data form and the privacy policy. It describes the code as it is; change it together with the code.

## On our server

| Data                                                                                   | Why                                               | Notes                                                                                                                                                             |
| -------------------------------------------------------------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phone number                                                                           | Sign in                                           | Hashed one-time codes; the SMS provider gets number and code                                                                                                      |
| Name, weight, motorcycles, fill-ups                                                    | Range and fuel estimates                          | Name and weight are optional                                                                                                                                      |
| Emergency contacts                                                                     | Offered on the SOS screen                         | Also kept on the phone. The rider sends the SMS from their own SMS app                                                                                            |
| Points of a planned trip, search text, position when leaving a route                   | Planning, search, a new way back                  | Our server passes the coordinates or the text on to the routing, search, elevation and weather providers, without saying who asks. Saved trips stay until deleted |
| Hazards: place, time, voice note                                                       | Warn others                                       | Others see no name; a voice note is heard only after approval                                                                                                     |
| Position when voting on a hazard                                                       | Only people nearby may vote                       | Compared, not stored                                                                                                                                              |
| Reviews and photos                                                                     | Shown after approval                              | Position and camera data are removed from photos                                                                                                                  |
| Days on which the app was used, routes taken into the planner                          | Counts for us                                     | No position                                                                                                                                                       |
| Totals of a ride: day, distance, moving time                                           | Counts for us                                     | Only after a yes; off deletes them                                                                                                                                |
| A business on the web: name, contact number, the number or photo that proves ownership | Check who owns a place; an SMS after the decision | Only staff see them. Photos of papers are deleted with the decision. What is approved about the place is public                                                   |
| Numbers of a managed place                                                             | The owner sees what the page brings               | Four totals per place and day: mark shown, opened, called, way there. No rider, no address, no time of day                                                        |
| Payments of a business                                                                 | Books                                             | Place, days, price, receipt number, number of a refund. No card number ever reaches us. Kept after the account is deleted, without the business                                       |
| IP address                                                                             | Limits on sign-in, audit log of staff             |                                                                                                                                                                   |

## Only on the phone

Recorded rides (track, speed, heights), downloaded maps, the crash sensor. A ride leaves the phone only when the rider shares it.

## Deleting an account

In the app (profile, «حذف حساب») or at `/account/delete` on the API, with a code by SMS. It works at once (D-057).

- Deleted: every row of the rider, their photos and voice notes, shared links, their business with its requests and answers; on the phone also the recorded rides.
- Kept: in the audit log, that a decision was made and by whom, without the rider's text, position, name or number; places that were approved stay on the map without an owner; plans that were not saved, up to a day in the cache; for a suspended or banned account the number, status and reason.

## Ads

- **The app contains ads.** Declare it in the store.
- No personalised ads. No ad library in the app, and no advertising id (`AD_ID` is blocked in `app.json` and checked on the emulator).
- An ad network gets the name of the page type (such as `route_detail`) from **our server**, and nothing else: no position, account, IP address or device.
- A tap opens the advertiser's site in the browser. From there on that site sees what any site sees.
- Views and taps are totals per day. To count a rider once a minute, their account id is kept in memory for 60 seconds, next to the id of the ad.
- The app reports opening or calling a place only when it is sponsored; for other places the server isn't told.
- Sponsored places are fetched as one list for the whole country, not by area.

## Privacy review of an ad network

Do this before writing the adapter for Tapsell, Adivery or Yektanet. **None has been checked yet**, and which of them can do the first point is unknown.

1. [ ] It can be asked from server to server for a text ad, without a library in the app and without data about the rider. If not, stop: that needs a new decision by the owner.
2. [ ] Its contract allows ads without personalisation, and counting by us.
3. [ ] Its links go to https pages, and we know which redirects and trackers are in them.
4. [ ] We can refuse categories (gambling, loans, medicine, fake downloads) and block a single ad.
5. [ ] What it stores, where and for how long is in writing, and in our privacy policy.
6. [ ] Its key is in the environment only.

## Known gaps

- Nothing is deleted by age yet: old sign-in codes with their IP address (they do go with the account), and the audit log.
- How long server logs (with IP addresses) and database backups are kept is decided with the hosting. A deleted account stays in a backup until that backup expires; the privacy policy has to say how long.
