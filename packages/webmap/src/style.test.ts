import { mapColours } from '@ride/ui';
import { expect, it } from 'vitest';
import { mapStyle, routeLayers } from './style';

const at = 'https://rekab.example';
const maps = [{ url: '/basemap/overview/1' }, { url: '/basemap/gilan/2' }];

it.each(['light', 'dark'] as const)('%s: takes its colours from the design', (theme) => {
  const m = mapColours[theme];
  const { layers } = mapStyle(maps, theme, at);
  const paint = (id: string) => layers.find((l) => l.id === id)?.paint;
  expect(paint('background')).toMatchObject({ 'background-color': m.bg });
  expect(paint('base1-earth')).toMatchObject({ 'fill-color': m.land });
  expect(paint('base1-water')).toMatchObject({ 'fill-color': m.water });
  expect(paint('base1-shore')).toMatchObject({ 'line-color': m.shore });
  expect(paint('base1-major_road')).toMatchObject({ 'line-color': m.major });
  expect(paint('base1-highway')).toMatchObject({ 'line-color': m.motorway });
  expect(paint('base1-places')).toMatchObject({ 'circle-color': m.names });
});
it('white roads have an edge below them, and only they', () => {
  const ids = mapStyle(maps, 'light', at).layers.map((l) => l.id);
  expect(ids.indexOf('base0-major_road-edge')).toBe(ids.indexOf('base0-major_road') - 1);
  expect(JSON.stringify(mapStyle(maps, 'dark', at).layers)).not.toContain('-edge');
});
it('the coast is the outline of the water areas, not of rivers drawn as lines', () => {
  const { layers } = mapStyle(maps, 'dark', at);
  const shore = layers.find((l) => l.id === 'base0-shore')!;
  const water = layers.find((l) => l.id === 'base0-water')!;
  expect(shore).toMatchObject({ type: 'line', 'source-layer': 'water' });
  expect('filter' in shore && shore.filter).toEqual('filter' in water && water.filter);
});
it('everything comes from our own address', () => {
  const { sources } = mapStyle(maps, 'light', at);
  expect(sources.base1).toMatchObject({ url: `pmtiles://${at}/basemap/gilan/2` });
});
it('a route is 5 px on an edge of 9', () => {
  const [edge, line] = routeLayers('trip', 'light');
  expect(edge).toMatchObject({
    source: 'trip',
    paint: { 'line-color': mapColours.light.routeEdge, 'line-width': 9 },
  });
  expect(line).toMatchObject({
    source: 'trip',
    paint: { 'line-color': mapColours.light.route, 'line-width': 5 },
  });
});
