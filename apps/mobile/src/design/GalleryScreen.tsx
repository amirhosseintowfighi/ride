import {
  contrast,
  icons,
  illustrations,
  radius,
  space,
  target,
  type,
  type IconName,
  type IllustrationName,
  type Theme,
  type ThemeName,
  type TypeName,
} from '@ride/ui';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Contour, Icon, Illustration, RouteStrip } from './art';
import { Glass, GlassScene } from './Glass';
import { RIDE_TEXT_MAX, textStyle, ThemeProvider, useTheme } from './theme';

const THEMES: Record<ThemeName, string> = { dark: 'شب', light: 'روز', ride: 'سواری' };
const COLOURS: (keyof Theme)[] = [
  'ink',
  'muted',
  'accent',
  'accentText',
  'success',
  'warning',
  'danger',
  'info',
];
const SAMPLE = 'جاده‌ی چالوس، ۱۲۳ کیلومتر';
/** made up, as the label says: the gallery needs no API */
const LINE = Array.from({ length: 60 }, (_, i): [number, number] => [
  51.4 - i / 90,
  36.1 + i / 200 + Math.sin(i / 3) / 60,
]);
const HEIGHTS = LINE.map((_, i) => 1300 + 1400 * Math.sin((i / 59) * Math.PI) ** 2);

export function GalleryScreen({ theme = 'dark' }: { theme?: ThemeName }) {
  const [name, setName] = useState(theme);
  return (
    <ThemeProvider name={name}>
      <Page name={name} onTheme={setName} />
    </ThemeProvider>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space[3] }}>
      <Text style={textStyle(c, 'h2')}>{title}</Text>
      {children}
    </View>
  );
}

function Page({ name, onTheme }: { name: ThemeName; onTheme: (n: ThemeName) => void }) {
  const { c } = useTheme();
  const caption = { ...textStyle(c, 'caption'), color: c.muted };
  const chips = (
    <View style={styles.wrap}>
      {(['fuel', 'wrench', 'bed'] as const).map((i, n) => (
        <View
          key={i}
          style={[
            styles.chip,
            { borderColor: c.controlLine },
            n === 0 && { backgroundColor: c.accent, borderColor: c.accent },
          ]}
        >
          <Icon name={i} size={22} color={n === 0 ? c.accentInk : c.ink} />
          <Text style={[textStyle(c, 'caption'), n === 0 && { color: c.accentInk }]}>
            {['پمپ‌بنزین', 'تعمیرگاه', 'اقامتگاه'][n]}
          </Text>
        </View>
      ))}
    </View>
  );
  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={{ padding: space[4], paddingTop: 48, gap: space[5] }}
      testID="gallery"
    >
      <View style={[styles.wrap, { gap: space[2] }]}>
        {(Object.keys(THEMES) as ThemeName[]).map((n) => (
          <Pressable
            key={n}
            onPress={() => onTheme(n)}
            accessibilityRole="button"
            accessibilityState={{ selected: n === name }}
            style={[
              styles.theme,
              { borderColor: c.controlLine, backgroundColor: n === name ? c.accent : c.surface },
            ]}
            testID={`theme-${n}`}
          >
            <Text style={[textStyle(c, 'body'), n === name && { color: c.accentInk }]}>
              {THEMES[n]}
            </Text>
          </Pressable>
        ))}
      </View>

      <Section title="شیشه روی تصویر">
        <GlassScene
          style={{ borderRadius: radius.card, height: 260, justifyContent: 'flex-end' }}
          background={
            <View style={{ flex: 1, backgroundColor: c.surface }}>
              <Contour opacity={0.06} />
              <Illustration name="ride" on="surface" />
            </View>
          }
        >
          <Glass style={{ margin: space[2], padding: space[3], gap: space[2] }} testID="glass-art">
            <Text style={textStyle(c, 'h2')}>{SAMPLE}</Text>
            {chips}
          </Glass>
        </GlassScene>
      </Section>
      <Section title="شیشه روی نقشه (بدون محو)">
        <View style={{ borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.bg }}>
          <Contour opacity={0.06} />
          <View style={{ padding: space[2] }}>
            <Illustration name="plan" style={{ height: 150, alignSelf: 'center' }} />
          </View>
          <Glass over="map" style={{ ...styles.pill, margin: space[2] }} testID="glass-map">
            <Icon name="search" />
            <Text style={textStyle(c, 'body')}>جست‌وجوی جا یا نشانی</Text>
          </Glass>
        </View>
      </Section>

      <Section title="رنگ‌ها و کنتراست">
        <View style={styles.wrap}>
          {COLOURS.map((k) => (
            <View key={k} style={[styles.swatch, { backgroundColor: c.surface }]}>
              <View style={[styles.dot, { backgroundColor: c[k] }]} />
              <Text style={textStyle(c, 'caption')}>{k}</Text>
              <Text style={caption}>{contrast(c[k], c.surface).toFixed(1)}</Text>
            </View>
          ))}
        </View>
      </Section>
      <Section title="نوشته‌ها">
        {(Object.keys(type) as TypeName[]).map((n) => (
          <Text
            key={n}
            style={textStyle(c, n)}
            maxFontSizeMultiplier={n.startsWith('ride') ? RIDE_TEXT_MAX : undefined}
          >
            {n === 'rideHuge' ? '۸۷' : SAMPLE}
          </Text>
        ))}
      </Section>
      <Section title="نمادها">
        <View style={styles.wrap}>
          {(Object.keys(icons) as IconName[]).map((n) => (
            <View key={n} style={{ padding: space[1] }}>
              <Icon name={n} size={28} />
            </View>
          ))}
        </View>
      </Section>
      <Section title="نوار مسیر (داده‌ی نمایشی)">
        <View style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: space[3] }}>
          <RouteStrip line={LINE} heights={HEIGHTS} label="مسیر و ارتفاع نمایشی" />
        </View>
      </Section>
      <Section title="تصویرها">
        <View style={styles.wrap}>
          {(Object.keys(illustrations) as IllustrationName[]).map((n) => (
            <View key={n} style={{ width: '48%' }}>
              <Illustration name={n} />
              <Text style={caption}>{n}</Text>
            </View>
          ))}
        </View>
      </Section>
      <View testID="gallery-end" style={{ height: space[4] }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1], justifyContent: 'space-between' },
  theme: {
    flex: 1,
    minHeight: target.app,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    minHeight: target.app,
    paddingHorizontal: space[2],
    borderRadius: radius.sheet,
    borderWidth: 1,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: target.app,
    paddingHorizontal: space[3],
    borderRadius: radius.sheet,
  },
  swatch: { width: '23%', padding: space[1], borderRadius: radius.control, alignItems: 'center' },
  dot: { width: 40, height: 40, borderRadius: 20 },
});
