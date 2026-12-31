import { formatJalaliDate, formatNumberFa, t, type Me, type UserMotorcycle } from '@ride/shared';
import { radius, space, target, type IconName } from '@ride/ui';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Icon } from './design/art';
import { themed, Txt, useTheme } from './design/theme';
import { Note } from './ui';

export type HomePath =
  | '/ride'
  | '/sos'
  | '/plan'
  | '/map'
  | '/routes'
  | '/trips'
  | '/rides'
  | '/fuel'
  | '/packs'
  | '/garage'
  | '/profile'
  | '/spike';

export const bikeName = (b: UserMotorcycle) => b.nickname ?? `${b.model.make} ${b.model.model}`;

interface Props {
  me: Me | null;
  bikes: UserMotorcycle[];
  /** signed in, but the API can't be reached right now (D-029) */
  offline: boolean;
  now?: Date;
  go: (path: HomePath) => void;
  onSignOut: () => void;
  /** recorded rides live only on this phone: signing out deletes them */
  hasRides?: boolean;
  recording?: boolean;
}

/** [label, screen, icon, needs the server] */
type Entry = readonly [string, HomePath, IconName, boolean?];
const GROUPS: readonly (readonly Entry[])[] = [
  [
    ['برنامه‌ریزی سفر', '/plan', 'route'],
    ['نقشه', '/map', 'pin'],
    ['مسیرهای پیشنهادی', '/routes', 'bends', true],
  ],
  [
    ['سفرهای من', '/trips', 'flag'],
    ['سفرهای ثبت‌شده', '/rides', 'clock'],
    ['بنزین زدم', '/fuel', 'fuel'],
  ],
  [
    ['نقشه‌های آفلاین', '/packs', 'download'],
    ['گاراژ', '/garage', 'motorcycle', true],
    ['پروفایل و همراه‌های اضطراری', '/profile', 'user', true],
    ['آزمون‌های دستگاه', '/spike', 'wrench'],
  ],
];

export function HomeScreen({
  me,
  bikes,
  offline,
  now = new Date(),
  go,
  onSignOut,
  hasRides = false,
  recording = false,
}: Props) {
  const s = useStyles();
  const { c } = useTheme();
  const bike = bikes[0];
  const [leaving, setLeaving] = useState(false);
  return (
    <ScrollView style={s.root} contentContainerStyle={s.content}>
      <View style={s.head}>
        <Txt as="display">{t('app.name')}</Txt>
        <Txt tone="muted" testID="today">
          {formatJalaliDate(now)}
        </Txt>
      </View>
      {offline && (
        <View testID="offline-banner">
          <Note kind="info" alert>
            آفلاین هستی. وقتی دوباره به اینترنت وصل شوی، حسابت خودکار همگام می‌شود.
          </Note>
        </View>
      )}
      <View>
        <Txt as="h2" testID="greeting">
          {me?.displayName ? `سلام ${me.displayName}` : 'سلام'}
        </Txt>
        {(!offline || bike) &&
          (bike ? (
            <Txt tone="muted" testID="active-bike">
              {bikeName(bike)} · باک {formatNumberFa(bike.tankL, { fractionDigits: 1 })} لیتر
            </Txt>
          ) : (
            <Txt tone="muted">هنوز موتوری در گاراژ نیست.</Txt>
          ))}
      </View>
      <View style={s.first}>
        <Big
          label={recording ? 'سفر در حال ثبت' : 'ثبت سفر'}
          icon="motorcycle"
          colours={[c.accent, c.accentInk]}
          onPress={() => go('/ride')}
          testID="open-ride"
          grow={2}
        />
        <Big
          label="کمک"
          icon="shield"
          colours={[c.danger, c.dangerInk]}
          onPress={() => go('/sos')}
          testID="open-sos"
          grow={1}
        />
      </View>
      {GROUPS.map((group, i) => (
        <View key={i} style={s.group}>
          {group
            .filter(([, , , server]) => !(offline && server))
            .map(([label, path, icon], n) => (
              <Entry
                key={path}
                label={label}
                icon={icon}
                first={n === 0}
                onPress={() => go(path)}
                testID={`open-${path.slice(1)}`}
              />
            ))}
        </View>
      ))}
      {!offline && (
        <>
          {leaving && (
            <Note testID="sign-out-warning">
              سفرهای ثبت‌شده فقط روی همین گوشی‌اند و با خروج پاک می‌شوند.
            </Note>
          )}
          <View style={s.group}>
            <Entry
              label={leaving ? 'خروج و پاک شدن سفرها' : 'خروج از حساب'}
              icon="logout"
              first
              onPress={() => (hasRides && !leaving ? setLeaving(true) : onSignOut())}
              testID="sign-out"
            />
          </View>
        </>
      )}
    </ScrollView>
  );
}

function Big({
  label,
  icon,
  colours: [backgroundColor, color],
  onPress,
  testID,
  grow,
}: {
  label: string;
  icon: IconName;
  colours: [string, string];
  onPress: () => void;
  testID: string;
  grow: number;
}) {
  const s = useStyles();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.big, { backgroundColor, flex: grow }, pressed && s.pressed]}
    >
      <Icon name={icon} size={40} color={color} />
      <Txt as="h1" style={{ color }}>
        {label}
      </Txt>
    </Pressable>
  );
}

function Entry({
  label,
  icon,
  first,
  onPress,
  testID,
}: {
  label: string;
  icon: IconName;
  first: boolean;
  onPress: () => void;
  testID: string;
}) {
  const s = useStyles();
  const { c } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.entry, !first && s.divided, pressed && s.pressed]}
    >
      <Icon name={icon} color={c.accent} />
      <Txt style={s.label}>{label}</Txt>
      <Icon name="next" size={20} color={c.muted} />
    </Pressable>
  );
}

const useStyles = themed((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  content: { padding: space[4], paddingTop: 56, gap: space[3] },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  first: { flexDirection: 'row', gap: space[2] },
  big: {
    minHeight: 132,
    borderRadius: radius.card,
    padding: space[3],
    justifyContent: 'space-between',
  },
  group: {
    backgroundColor: c.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: c.line,
    overflow: 'hidden',
  },
  entry: {
    minHeight: target.app,
    paddingHorizontal: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  divided: { borderTopWidth: 1, borderColor: c.line },
  label: { flex: 1 },
  pressed: { opacity: 0.7 },
}));
