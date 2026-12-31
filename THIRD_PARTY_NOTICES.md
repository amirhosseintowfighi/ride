# Third-party notices

`LICENSE` covers this project's own source code. The material below belongs to others and keeps its own terms.

## Font
**Vazirmatn**: Copyright 2015 The Vazirmatn Project Authors (https://github.com/rastikerdar/vazirmatn). SIL Open Font License 1.1, full text in `apps/mobile/assets/fonts/OFL.txt` and `apps/admin/src/fonts/OFL.txt`, also in `apps/web/src/fonts/` and `apps/api/assets/fonts/`. The map glyphs in `apps/mobile/assets/map/glyphs/` are generated from it and stay under the same licence.

## Icons
**Lucide** (https://lucide.dev): Copyright 2026 Lucide Icons and Contributors, ISC License. Some of its icons come from **Feather**, Copyright 2013-present Cole Bemis, MIT License. 46 of them are copied into `packages/ui/src/icons.lucide.ts`; both licences in full in `packages/ui/LUCIDE-LICENSE.txt`. The motorcycle and hazard icons and all drawings are our own.

## Map data
- **OpenStreetMap**: © OpenStreetMap contributors, Open Database License 1.0 (https://www.openstreetmap.org/copyright, https://opendatacommons.org/licenses/odbl/1-0/). It covers the places in `data/osm/`, the seeded places and routes, the offline packs and the map tiles. Data derived from it stays under the ODbL.
- **Protomaps basemaps** (https://protomaps.com, https://github.com/protomaps/basemaps): the map tiles are cut from Protomaps' daily builds, which are made from OpenStreetMap data (ODbL) and Natural Earth (public domain). The Protomaps basemaps code is under the BSD 3-Clause License.

## Weather and elevation
**Open-Meteo** (https://open-meteo.com), CC BY 4.0. Its elevation comes from the Copernicus DEM (© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA). Used only when these providers are switched on.

**Terrain Tiles** on AWS Open Data (https://registry.opendata.aws/terrain-tiles/), made by Mapzen. The heights of the seeded routes come from it. For Iran it is built from public data: SRTM and GMTED2010 (courtesy of the U.S. Geological Survey) and ETOPO1 (U.S. National Oceanic and Atmospheric Administration). Full list: https://github.com/tilezen/joerd/blob/master/docs/attribution.md

## Main runtime libraries
| Library | Licence |
|---|---|
| React, React Native, Expo and its modules | MIT |
| MapLibre React Native | MIT |
| MapLibre Native | BSD 2-Clause |
| MapLibre GL JS, PMTiles (admin and web map) | BSD 3-Clause |
| Terra Draw and its MapLibre adapter (admin map) | MIT |
| op-sqlite (SQLite itself is public domain) | MIT |
| zustand, TanStack Query, react-native-svg, react-native-view-shot, jalaali-js, Zod | MIT |
| Next.js, Recharts (admin charts) | MIT |
| Fastify and its plugins, ioredis, node-postgres | MIT |
| Prisma, AWS SDK for JavaScript | Apache 2.0 |
| sharp | Apache 2.0 (its prebuilt libvips: LGPL 3.0 or later) |

These are the direct dependencies. Each package, including indirect ones, ships its own licence text in `node_modules`. The app needs a complete, generated list before it is published in a store.
