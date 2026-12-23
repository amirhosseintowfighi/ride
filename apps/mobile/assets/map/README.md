Map glyphs (signed-distance PBF) generated from `assets/fonts/Vazirmatn-*.ttf` (SIL OFL 1.1, see `assets/fonts/OFL.txt`).
They ship inside the app, so labels need no glyph server. The ranges cover Latin, Arabic/Persian, punctuation (ZWNJ) and the
Arabic presentation forms MapLibre uses for joined letters. Regenerate with
`build_pbf_glyphs <dir with the ttf files> <out dir>` (`cargo install build_pbf_glyphs`, v1.5.1) and keep the same ranges.
`plugins/with-map-assets.js` copies this folder to Android's `assets/map/`.
