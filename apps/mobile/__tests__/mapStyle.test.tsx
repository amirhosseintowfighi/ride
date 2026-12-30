import { mapColours, mapImages, mark } from '@ride/ui';
import { render, screen } from '@testing-library/react-native';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Text } from 'react-native';
import { ThemeProvider, useMapTheme } from '../src/design/theme';
import { DRAWN_FROM, MAP_IMAGES } from '../src/map/images';
import { mapStyle, routePaint } from '../src/map/style';

const lib = join(__dirname, '../scripts/emulator-lib.sh');

it('both maps have the same layers, apart from the edge that white roads need', () => {
  const ids = (t: 'dark' | 'light') => mapStyle('/x.pmtiles', t).layers.map((l) => l.id);
  expect(ids('light').filter((id) => id !== 'roads-major-casing')).toEqual(ids('dark'));
  expect(ids('dark')).toContain('shoreline');
});
it('each map uses the colours of its own theme only', () => {
  const used = (t: 'dark' | 'light') =>
    new Set(JSON.stringify(mapStyle('/x.pmtiles', t)).match(/#[0-9A-Fa-f]{6}/g));
  for (const t of ['dark', 'light'] as const)
    for (const colour of used(t)) expect(Object.values(mapColours[t])).toContain(colour);
});
it('the line of a route is wider while riding', () => {
  expect(routePaint('light').line).toEqual({ 'line-color': '#B86A00', 'line-width': 5 });
  expect(routePaint('dark', true).line).toEqual({ 'line-color': '#FFB020', 'line-width': 10 });
});
it('the bitmaps are made from the drawings of today', () => {
  // otherwise: pnpm --filter @ride/api exec tsx ../mobile/scripts/map-images.mts
  expect(DRAWN_FROM).toBe(createHash('sha256').update(JSON.stringify(mapImages)).digest('hex'));
  expect(Object.keys(MAP_IMAGES)).toEqual(Object.keys(mapImages));
  for (const name of Object.keys(mapImages))
    expect(existsSync(join(__dirname, `../src/map/images/${name}@3x.png`))).toBe(true);
});
it('the emulator looks for the colours that the map has', () => {
  const text = readFileSync(lib, 'utf8');
  expect(text).toContain(
    `symbol='${mark.symbol}' danger='${mark.danger}' name_dark='${mapColours.dark.name}' land_dark='${mapColours.dark.land}'`,
  );
});
it('the phone passes its theme on to the app', () => {
  const { expo } = JSON.parse(readFileSync(join(__dirname, '../app.json'), 'utf8'));
  expect(expo.userInterfaceStyle).toBe('automatic');
});
it('riding is night for the map, and only a light theme is day', async () => {
  const Name = () => <Text>{useMapTheme()}</Text>;
  await render(
    <>
      <ThemeProvider name="ride">
        <Name />
      </ThemeProvider>
      <ThemeProvider name="light">
        <Name />
      </ThemeProvider>
    </>,
  );
  expect(screen.getByText('dark')).toBeTruthy();
  expect(screen.getByText('light')).toBeTruthy();
});
