Map glyphs (signed-distance PBF) generated from `assets/fonts/Vazirmatn-*.ttf` (SIL OFL 1.1, see `assets/fonts/OFL.txt`).
They ship inside the app, so labels need no glyph server. All 256 blocks are here, empty ones too: one label in a script
without its block (a village name in Azerbaijani, say) makes MapLibre log an error and can cost the tile its labels.
Regenerate with `build_pbf_glyphs <dir with the ttf files> <out dir>` (`cargo install build_pbf_glyphs`, v1.5.1) and keep
every file. `plugins/with-map-assets.js` copies this folder to Android's `assets/map/`.

`sprite-*`: the symbols of places and hazards, drawn from `packages/ui/src/map.ts`. Don't edit them:
`pnpm --filter @ride/ui exec vitest run -u` writes them, and a test there fails when they are out of date.
