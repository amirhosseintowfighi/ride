# Design of Rekab

**Approved by the owner (D-065).** This document decides; the mockup in `design-refs/mockups.html` only illustrates. See section 6 for what is built.

Visual only: behaviour, API, data, the meaning of texts and the intent of every test stay as they are.

Three pillars: minimalism, vector art, glass where something floats. Dark first ("night ride"), a light "daylight" theme, and a high-contrast riding mode. One accent: saffron amber. Nothing competes with the map.

Never: gradients in purple or blue, glass on glass, glass under long text or tables, heavy shadows, emoji or characters as icons, stock photos, two icon sets, striped dense tables, a second accent hue.

## 1. Tokens

One source, a new package `packages/ui` (`tokens.ts`). Mobile reads it directly. The web and admin get CSS variables from it, and a test fails if the two differ. A second test computes every contrast in this document.

### Colour

"New" = not in the brief. Contrast is measured on `bg` / `surface`.

| Token | Dark | Contrast | Light | Contrast | Use |
| --- | --- | --- | --- | --- | --- |
| `bg` | `#0B0E11` | | `#F5F2EC` | | page |
| `surface` | `#12171C` | | `#FFFFFF` | | cards, sheets, forms, tables |
| `ink` | `#F2F5F7` | 17.7 / 16.5 | `#12171C` | 16.1 / 18.0 | text |
| `muted` | `#8A94A0` | 6.3 / 5.9 | `#5B6470` | 5.4 / 6.0 | secondary text, on solid only |
| `line` | white 10% | | `#0B0E11` 8% | | dividers, never the only edge of a control |
| `control-line` (new) | white 40% | 3.8 | `#0B0E11` 50% | 3.6 | edge of inputs and outlined buttons (3:1 needed) |
| `accent` | `#FFB020` | 10.6 / 9.9 | `#B86A00` | **3.7 / 4.1** | fills, icons, lines, selected state |
| `accent-text` (new) | `#FFB020` | 10.6 / 9.9 | `#965500` | 5.2 / 5.8 | links and accent text |
| `accent-ink` | `#0B0E11` | 10.6 on accent | `#0B0E11` | 4.7 on accent | text on an accent fill |
| `success` | `#3DD68C` | 10.3 / 9.6 | `#0B7A45` (new) | 4.8 / 5.4 | |
| `warning` | `#FFB020` | 10.6 / 9.9 | `#8A5000` (new) | 5.8 / 6.5 | always with an icon and a word |
| `danger` | `#FF5C5C` | 6.4 / 6.0 | `#C42B2B` (new) | 5.0 / 5.6 | |
| `info` | `#58B8FF` | 9.0 / 8.3 | `#0B6BB0` (new) | 5.0 / 5.6 | status only, never decoration |
| on `danger` | `#0B0E11` | 6.4 | `#FFFFFF` | 5.6 | white on `#FF5C5C` is only 3.0 |

**Why the new values:** the brief gives one set of status colours. On the light theme they reach 1.6 to 3.0 as text, and the light accent 3.7. Its own rule asks for 4.5. The brief's values stay for the dark theme and for fills.

Warning and accent are the same colour in the dark theme. So a warning always has the triangle icon and a word, and is never a plain amber button.

### Riding mode (navigation, recording, SOS, crash)

Always dark, in both themes: `#0B0E11`, `#F2F5F7`, accent, danger. No `muted` text: it falls to 4.2 on the HUD over something white. Secondary text is `#C7D0D8`. Off-route and SOS panels are solid.

### Glass

| | `glass-dark` | `glass-light` | `glass-hud` | over the live map by day |
| --- | --- | --- | --- | --- |
| Fill | `rgba(22,27,32,.55)` | `rgba(255,255,255,.62)` | `rgba(11,14,17,.85)` | `rgba(255,255,255,.85)` |
| Blur | 24 px, saturate 140% | 20 px | 14 px | 14 px |
| Border | white 12% | `#0B0E11` 8% | white 16% | `#0B0E11` 16% |
| Top highlight | white 8% | none | none | none |
| Radius | 24 | 24 | 24 | 24 |
| Fallback fill | .92 | .92 | .92 | .92 |

Measured on the colour that results, worst case, without counting on the blur:

| Behind the glass | dark: ink | dark: muted | light: ink | light: muted |
| --- | --- | --- | --- | --- |
| our own map (land, water) | 16.0 | 5.7 | 15.8 | 5.2 |
| the amber route line | 5.4 | **1.9** | | |
| mid-grey photo | 8.4 | **3.0** | 11.6 | **3.9** |
| white photo (dark) / black photo (light) | **3.5** | **1.3** | 6.7 | **2.2** |

Rules that follow:

1. Text on glass is `ink`. `muted` and accent text only on solid or on the .92 fallback.
2. Over a photo there is a scrim between photo and glass (`bg`, 60%, no gradient colours). In the app it lies inside the glass, under its fill: the same colour comes out, and no edge shows on the photo. With it the exact recipe holds: 9.5 dark, 12.3 light.
3. A selected chip is solid accent with `accent-ink`, not tinted glass.
4. One layer. A sheet inside a modal is solid. A sheet with more than about three lines is solid with a glass head.
5. Fallback when there is no `backdrop-filter`, with `prefers-reduced-transparency`, `forced-colors`, on Android below 12, and when the phone asks for less transparency. Android has no such setting for apps to read; there high-contrast text counts.
6. **Over the live map** (search, chips, the head of the sheet) the fill is .85, and Android draws it without blur, because it can't blur the map in its fast drawing mode. Only `ink` on it: at least 11.7 dark and 12.8 light, over any colour.

**On phones the recipe can't be exact.** `expo-blur` takes an intensity from 1 to 100 and a tint, not pixels and saturation. We set the fill, border and highlight ourselves and match the blur by eye. On Android it blurs only a view that is wrapped as its target, and really only from Android 12.

### Type

Vazirmatn everywhere. Web and admin use the variable file they already have. React Native doesn't handle variable fonts reliably on Android, so the app gets static cuts of the same family: Regular, Medium, Bold.

| Style | Size/line | Weight | |
| --- | --- | --- | --- |
| `display` | 32/40 | 700 | one per screen |
| `h1` | 24/32 | 700 | |
| `h2` | 20/28 | 700 | |
| `body` | 15/26 | 400 | |
| `caption` | 13/20 | 500 | the smallest text there is |
| `ride-huge` (new) | 56/64 | 700 | speed, distance to the turn |
| `ride-title` (new) | 28/40 | 700 | what to do |
| `ride-body` (new) | 20/32 | 500 | everything else while riding |

Today the app writes body text at 18. 15 is fine standing still, not on a motorcycle, so riding screens have their own sizes. Text grows with the phone's setting everywhere; riding sizes at most by 1.3.

Persian digits, line length at most 72ch, no letter-spacing (it breaks joined letters).

### Space, shape, motion

| | |
| --- | --- |
| Space | 4, 8, 12, 16, 24, 32, 48, 64 |
| Radius | 12 controls, 20 cards, 24 glass, 28 sheets and pills |
| Elevation | one: `0 8px 24px rgba(11,14,17,.12)`; dark: a `line` border instead; solid cards only |
| Touch | 64 dp in the app, primary 80 dp while riding; 48 px on the web; 40 px in the admin on a desktop |
| Focus | 3 px `accent-text`, 2 px away |
| Motion | 180 ms (press, chip), 240 ms (sheet), ease-out; none with reduced motion, none in the HUD |

## 2. Vector art

- **Contour motif:** topographic lines at 4 to 6% behind auth, empty states, the landing page and the business forms. Drawn from a formula once and stored as SVG. It is decoration and stands for no real place. Not behind tables, long text or the HUD.
- **Illustrations (12):** line drawings, `ink` and `accent`, 1.5 to 2 px, round caps, 320 × 240.
  - Scenes: planning a route, riding, a fuel stop with a companion.
  - Empty: trips, rides, routes, reviews, hazards, offline map.
  - Errors: no connection, something broke.
  - Success: arrived.
- **Route strip:** the real line of the route over its real heights. Without heights only the line; a height profile is never invented. Real approved photos come first.
- **Icons:** one set, 24 grid, 1.5 px, round. It replaces today's characters `★ × + −` and the text-only buttons get an icon beside the word, never instead of it. Direction icons are not mirrored; back and next are.
- **Source:** path data in `packages/ui/src`, drawn by `react-native-svg` in the app and inline on the web. The `.svg` files in `docs/design/svg` are generated from it.
- **Raster exception:** the native map can only take bitmaps for its symbols. They are generated from our SVGs at build time, like the launcher icon and the splash.

## 3. Map

One definition of colours in `packages/ui`, used by both styles. Source, layer names and filters stay.

| | Dark | Light |
| --- | --- | --- |
| Land | `#0F1418` | `#EFE8DA` |
| Water | `#0B1B22` | `#C9D9DC` |
| Shoreline (outline of the water areas) | `#2B4A57` | `#9DB4B9` |
| Minor / major / motorway | `#2A3138` / `#4A555F` / `#5F6B76` | `#DDD3C0` / `#FFFFFF` with casing `#978B73` / `#B9AC94` |
| Border | `#5F6B76`, dashed | `#8C8371`, dashed |
| Town names | `#C7D0D8`, halo land | `#12171C`, halo land |
| Route, 5 px | `#FFB020`, casing `#0B0E11` 9 px | `#B86A00`, casing `#12171C` 9 px |
| Places from zoom 11 | disc `#12171C`, ring `#8A94A0`, symbol `#FFB020` | disc `#3D4751`, ring `#FFFFFF`, symbol `#FFB020` |
| Places further away | dot `#FFB020`, hospital `#FF5C5C` | dot `#B86A00`, hospital `#C42B2B` |
| Hazards | sign `#FFB020`, drawing `#12171C` | the same |
| No map here | `#0B0E11` | `#F5F2EC` |

- Dark land and water differ by only 1.05:1, so the Caspian would vanish. **The shoreline makes it visible. Our tiles have no coast line** (checked: the sea is only there as an area), so the agreed fallback is built: a thin, 1 px outline of the areas in the existing water layer. It also runs around lakes and wide rivers. The cut edges of the tiles lie outside of what a tile shows, so no grid appears.
- **Places lose their colours** (today fuel is green, hospitals red, the rest blue). In duotone the symbol must carry the meaning: pump, cross, wrench, bed and so on, visible from zoom 11; below that dots. Hospital keeps `danger`: it is safety, not decoration.
- **The disc is dark in both themes.** The first plan said "ink disc", which is nearly white at night: amber on it has 1.7:1 and can't be seen. By day the disc is slate, not ink, so that the town names stay the darkest thing on the map; the label check depends on that.
- A category that staff add later gets a pin. Its own symbol needs one line in `packages/ui/src/map.ts`.
- **Hazards are a sign standing on its corner** with the drawing of the hazard. They were yellow dots, and next to amber dots for places nobody could have told them apart.
- "Verified" is today's amber ring. It is a small tick on the disc now, so it can't be mistaken for "selected".
- «سپانسری» keeps its solid label at every zoom, unchanged.
- "Dark terrain" means the land colour. We have no hillshade data and don't pretend to.

- Navigation draws the route twice as wide, as before (10 px, casing 16).
- The app takes the theme from the phone, navigation is always dark (D3). On the web it takes the theme from the nearest `data-theme`, without one from the browser (D4; the admin too since D5). A map that is already open keeps its colours when the browser changes theme; the page around it follows at once.

**Checks:** the label check counts near-black pixels, which exist only on a light map. It stays as it is for light, and gets a twin for dark that counts pixels near `#C7D0D8`. The fuel filter check counted green pixels. All places have one colour now, so it hides the other categories first and counts the dots of what is left. Thresholds stayed. That the label checks fail without labels was shown once, see [D2](../manual-tests/D2.md).

## 4. Screens

Every `testID`, label and order of actions stays. **S** = solid, **G** = glass.

### App (D3)

| Screen | Plan |
| --- | --- |
| Sign in, code | contour motif, scene "planning"; **G** card with one field; accent button. Persian error text under the field, solid |
| Safety notice | scene "riding", **S** text (it is long) |
| Home | stays a screen of its own, without places nearby. All twelve actions stay: record as the large accent action, SOS always visible in `danger`, the rest as rows with icons in groups |
| Map | full screen; **G** search pill and category chips, chosen ones accent; **S** accent button for my position, hazard beside it; place in a sheet with **G** head and **S** body |
| Place search | **S** list, icon per kind, sponsor label as today |
| Routes, route | cards with photo; route: strip or photo as hero, **G** stat chips on the scrim, then **S** sections |
| Reviews | **S**, SVG stars, empty state |
| Planner, trip | the points in one **G** card over the contour lines, options **S**; height chart in accent |
| Navigation | riding mode. Solid head with a 120 dp arrow, distance, road; HUD chips for remaining, mute, hazard, end. No ads, no decoration, no motion |
| Recording | riding mode, distance in `ride-huge`, large stop |
| Saved ride, rides, share card | **S** cards, the ride's real line; share card in the dark theme always |
| Fuel, garage, bike form, profile, packs, battery, delete account | **S** cards and forms, steppers with icons, empty states |
| Hazard | riding mode, six large tiles with today's hazard drawings in the new stroke |
| SOS, crash | full **S** panel in `danger`, largest targets, no map or glass behind |
| Device checks (`/spike`) | tokens only, plus the gallery for development builds |
| Launcher icon, splash | new, from the contour motif |

**Where the built app differs from the first plan** (D3; the table above is already corrected):

- **List of routes without strips.** The list the API sends has no line of the route, only the page of one route has it. A strip there would need a change of the API, and this redesign changes none.
- **Planner over contour lines, not over the map.** There is no map on that screen today; a live one behind a form would be new behaviour and costs drawing time.
- **Recording shows the distance large, not the speed.** The recording screen has never shown the speed of the moment. That would be new content.
- **Chips are 44 dp high to the eye, 64 dp to the finger.** They lie over the map all the time.
- **Riding sizes come by themselves:** in the `ride` theme `body`, `h2`, `h1` and `display` become the riding styles, so a screen part can be used in both. The largest number of the crash countdown is twice `ride-huge`.
- **One splash for both themes:** the mark on the dark ground. Android 12 and later show a picture only inside a circle, so it is drawn smaller there. Until the first screen is drawn, the ground is that of the theme.

### Public web (D4)

| Page | Plan |
| --- | --- |
| Frame | slim **G** bar on `/` and `/map`, **S** elsewhere; footer as it is, terms link included, no taller |
| `/` | always dark; today's headline, scene, **G** search, preview of the map drawn from the real lines of our routes (SVG, not a second live map: that would cost about a megabyte), routes with the shape of each road |
| `/map` | full height; **G** search, filters and place panel; the same map colours |
| `/search`, `/routes` | **S** list with icons; the shape of each road instead of a strip |
| `/places/…`, `/routes/…` | editorial column, 72ch, photos if there are any, the map of the route, **G** action bar at the bottom on phones |
| `/plan`, `/t/…` | map plus **S** panel |
| `/account`, `/terms`, errors | **S** card, contour motif, drawings for 404 and errors |
| Link previews (`/og`) | dark theme; the road, or the symbol of the place's category |

`sign` green and road-sign look of W1 go away completely.

### Business panel (D4)

As the web. **G** frame around **S** form on the contour motif; campaigns as cards with status chip; numbers and charts **S**. Pay page: **S** only.

### Admin (D5)

Light first, dark follows the system. Desktop: one **G** sidebar; phone: **S** bar. Tables: no stripes, 48 px rows, `line` between rows, numbers aligned, header sticks. Status chips: tint plus icon plus word. Charts: accent for the series that matters, neutrals for the others. Same links, same order, same labels.

**As built, where the plan left room** (D5):

- **A theme that a browser calls light is light,** as on the web: there is no switch.
- **Numbers stand at the start of their column** with digits of equal width, like the words above them. Units follow the number in Persian, so this lines up the ones digits; at the far edge they would stand away from their heading.
- **The head of a table sticks only in wide windows** (from 1280 px). Below that a table that doesn't fit scrolls sideways inside its card, and a browser can't do both.
- **Queues stay cards, not tables:** they hold photos, comparisons and a reason to type.
- **On a phone the links are behind the button «فهرست»;** they were a long list above every page. The button is the only new word in the panel.
- **The old and the new value in the audit log** have an icon between them, where the character ← was. A screen reader says «شد».
- **Sign-in** has the contour lines and a **G** frame around the solid form, as the business panel.

### Same everywhere

«سپانسری» and «تبلیغ» look alike on all surfaces: solid, bordered, `ink` text, never accent, never glass. Mock data keeps its label «نمایشی».

**Where the built web differs from the first plan** (D4; the tables above are already corrected):

- **The shape of the road instead of a strip** in the lists. The strip keeps room for heights, which the API doesn't send for a route; without them the road was tiny. No strip on the page of a route either: the map right there shows the same road.
- **Wide windows:** planner, own trip and shared trip have the map beside the panel, where there was one narrow column. Warnings stay the first thing on a phone.
- **`/map` has a search field,** as planned. It is the form of `/`, leading to the same results.
- **The action bar of a place or route page** sticks to the lower edge on phones until one has scrolled to its own place, so its position in the reading order is the old one.
- **Page of a place without a photo:** nothing in its stead. A drawing could be taken for the place.
- **Two pages the API serves itself** (deleting an account, and a shared trip when there is no web address) got the same colours. They were not in the plan.

## 5. How it is checked

- Tokens: contrast test for every pair in this document, glass included, over the worst background.
- Existing: API, mobile, Playwright, emulator, all green in every milestone. A changed selector is listed in the pull request with the reason.
- New: Playwright photographs of each page in both themes; axe-like contrast check by our own script, no new dependency; reduced motion and reduced transparency.
- Emulator: photographs in both themes, right-to-left and overlap checks as today.
- **Frame time:** baseline from `main` first, then after D2 and D3, in the same run on the same machine: frames of the interface (`dumpsys gfxinfo`) and of the map (its own render events, because Android doesn't count them). Allowed: the 90th percentile at most 10% worse. The emulator draws in software, so this shows a regression but not how smooth a phone is. That goes into the phone checklist.
  - **Baseline (D1, today's screens, 30 December 2026)**, three rounds, median and 90th percentile in ms: map while dragging 152/168, 153/171, 156/170; a saved trip while scrolling 196/219, 197/227, 197/217; the gallery with real blur 193/226, 195/217, 181/212.
  - Rounds on one machine differ by about 6% at most. Another CI machine needed 1.6 times as long for the same screens, so **old numbers can't be compared with new ones**: D2 and D3 measure both on the same emulator, in the order main, branch, branch, main, because the machine itself changes over the minutes (`apps/mobile/scripts/emulator-design.sh`; only the JavaScript differs), and the run fails above 10%.
- **Contrast audit (D5, 31 December 2026).** One reader for web and admin (`@ride/ui/seen`) measures every text on the page against what really lies behind it, glass over its worst background. No text of any size below 4.5:1, none below 13 px:
  - tokens: every pair in this document, both themes, riding and glass;
  - public web, account and business panel: every page, both themes, 360 px and 1280 px;
  - admin: every page and the main states of each queue, both themes, 360 px and 1280 px;
  - app: the colours each screen may use come from the checked pairs; the emulator photographs are looked at by eye. Its screens are not measured pixel by pixel.
  - Not measured by the reader: disabled buttons (exempt), text inside photos, and the labels the map draws itself (they have their own check).
- **Speed (D5).** Production builds of before and after, in turns on the same machine, as a slow phone (processor 4× slower, 1.6 Mbit/s, 150 ms); medians. `apps/web/scripts/speed.mjs` repeats it.

  | | Script, kB | All, kB | First and largest paint, ms | Layout shift |
  | --- | --- | --- | --- | --- |
  | `/` | 186 → 151 | 345 → 335 | 700 → 780 | .017 → .003 |
  | `/routes` | 186 → 151 | 354 → 321 | 708 → 752 | .019 → .005 |
  | a route | 482 → 449 | 693 → 664 | 840 → 852 | .004 → .057 |
  | `/map` | 483 → 451 | 828 → 800 | 784 → 840 | .006 → .004 |
  | admin, sign-in | 139 → 148 | 257 → 272 | 684 → 704 | 0 → 0 |
  | admin, places | 141 → 146 | 309 → 301 | 648 → 656 | .348 → .004 |
  | admin, analytics | 297 → 264 | 420 → 400 | 728 → 704 | .308 → .004 |
  | admin, users | 183 → 185 | 340 → 329 | 672 → 656 | .308 → .060 |

  Before is `main` before D4 for the web, before D5 for the admin. The web paints 10 to 80 ms later for drawings and glass. The shift that is left comes from the typeface arriving after the first text; below .1 counts as good. The first measurement showed 45 kB more script on small admin pages: one drawing helper pulled in all of `@ride/shared` with its validation. The package is now marked as free of side effects, so a page gets only what it uses.
- Evidence: small JPEGs in `docs/evidence/design/`.

## 6. Milestones

| | Contents | Done when |
| --- | --- | --- |
| D1 (built) | `packages/ui`: tokens, glass, type, icons, 12 drawings, gallery (admin and app, development only), frame-time baseline | nothing changes for users yet |
| D2 (built) | map colours light and dark, symbols, both label checks | labels proven on the emulator in both themes |
| D3 (built) | app in both themes, launcher icon, splash | emulator photographs, frame time |
| D4 (built) | web, business panel, link previews | Playwright, photographs |
| D5 (built) | admin, contrast audit, speed | everything measured again |

D2 changes the map while the screens around it are still old, for as long as D3 and D4 take. That is fine on `main` as long as nothing is released in between.

## 7. Decided

1. **Home and map stay two screens.** No "places nearby": that would be new content.
2. **No blur over the live map on Android;** the .85 fill there, see the glass rules.
3. **The theme follows the phone or browser,** dark without a preference. Riding screens and the landing page `/` are always dark. No switch. A browser reports "light" when its user never chose, so "without a preference" only happens in old browsers and on phones.
4. `accent-text`, `control-line` and the darker light status colours are in.
5. New launcher icon and splash from the contour motif, in D3.
6. **Icons:** 46 from Lucide (ISC, copied paths, no dependency), 12 of our own.
7. **Places in duotone,** the hospital stays red.

## 8. Working with it

- Look at everything: `/gallery` in the admin (`pnpm --filter @ride/admin dev`, also `?theme=light`), `rekab://gallery` in a development build of the app. Released builds have neither.
- A token, icon or drawing changed: `pnpm --filter @ride/ui exec vitest run -u` writes `theme.css` and `docs/design/svg` again. CI fails when they are out of date.
- A map colour or symbol changed (`packages/ui/src/map.ts`): the same command writes the pictures for the app again (`apps/mobile/assets/map/sprite-*`). They are part of the app, so it needs a new build.
- The mark changed (`packages/ui/src/brand.ts`): the same command writes the launcher icon and the splash.
- Another Lucide icon: add its name in `packages/ui/scripts/icons.mjs` and run it as its first lines say.
- Web: `@import '@ride/ui/theme.css'`, then classes such as `bg-surface text-ink text-body rounded-card glass glass-map scrim ui-press`; drawings from `@ride/ui/web`. `apps/web/tests/e2e/design.spec.ts` opens every page in both themes, measures contrast, sizes and width, refuses colours of its own and leaves photographs in `apps/web/test-results/design`. Admin: the same, plus its building blocks in `apps/admin/src/components/ui.tsx` and `table-card` for tables; `apps/admin/tests/e2e/visual.spec.ts` checks it the same way. What both share: `@ride/ui/base.css` (page, focus, `card`, `link`), `@ride/webmap/map.css` (map buttons), `@ride/ui/seen` (the reader). App: `src/design` (`Txt`, `themed`, `useTheme`, `Glass`) and `src/ui` (cards, buttons, notes, fields). A test refuses colours written into a screen, touch targets below 64 dp and characters used as icons.

**Assumptions:** the three "onboarding scenes" go on the sign-in, code and safety screens, since the app has no onboarding slides. "Convoy" is only a drawing; there is no such feature. The app has no separate place page, so "place detail" is the sheet on the map plus the reviews screen; the packs hold no photos, so it has an icon header.
