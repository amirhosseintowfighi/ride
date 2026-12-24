import { formatJalaliDate, formatNumberFa, t, type Me, type UserMotorcycle } from '@ride/shared';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { BigButton } from './BigButton';
import { colors, type } from './theme';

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
  const bike = bikes[0];
  const [leaving, setLeaving] = useState(false);
  const secondary = (label: string, path: HomePath) => (
    <BigButton
      label={label}
      variant="secondary"
      onPress={() => go(path)}
      testID={`open-${path.slice(1)}`}
    />
  );
  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={type.huge}>{t('app.name')}</Text>
      <Text style={[type.body, styles.muted]} testID="today">
        {formatJalaliDate(now)}
      </Text>
      {offline && (
        <View style={styles.offline} accessibilityRole="alert" testID="offline-banner">
          <Text style={type.body}>
            آفلاین هستی. وقتی دوباره به اینترنت وصل شوی، حسابت خودکار همگام می‌شود.
          </Text>
        </View>
      )}
      <Text style={type.title} testID="greeting">
        {me?.displayName ? `سلام ${me.displayName}` : 'سلام'}
      </Text>
      {(!offline || bike) &&
        (bike ? (
          <Text style={type.body} testID="active-bike">
            {bikeName(bike)} · باک {formatNumberFa(bike.tankL, { fractionDigits: 1 })} لیتر
          </Text>
        ) : (
          <Text style={[type.body, styles.muted]}>هنوز موتوری در گاراژ نیست.</Text>
        ))}
      <View style={styles.spacer} />
      <BigButton
        label={recording ? 'سفر در حال ثبت' : 'ثبت سفر'}
        onPress={() => go('/ride')}
        testID="open-ride"
      />
      <BigButton label="کمک" variant="danger" onPress={() => go('/sos')} testID="open-sos" />
      <BigButton label="برنامه‌ریزی سفر" onPress={() => go('/plan')} testID="open-plan" />
      <BigButton label="نقشه" onPress={() => go('/map')} testID="open-map" />
      {!offline && secondary('مسیرهای پیشنهادی', '/routes')}
      {secondary('سفرهای من', '/trips')}
      {secondary('سفرهای ثبت‌شده', '/rides')}
      {secondary('بنزین زدم', '/fuel')}
      {secondary('نقشه‌های آفلاین', '/packs')}
      {!offline && secondary('گاراژ', '/garage')}
      {!offline && secondary('پروفایل و همراه‌های اضطراری', '/profile')}
      {secondary('آزمون‌های دستگاه', '/spike')}
      {!offline && (
        <>
          {leaving && (
            <Text style={type.body} testID="sign-out-warning">
              سفرهای ثبت‌شده فقط روی همین گوشی‌اند و با خروج پاک می‌شوند.
            </Text>
          )}
          <BigButton
            label={leaving ? 'خروج و پاک شدن سفرها' : 'خروج از حساب'}
            onPress={() => (hasRides && !leaving ? setLeaving(true) : onSignOut())}
            variant="secondary"
            testID="sign-out"
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1, padding: 24, paddingTop: 72, gap: 12 },
  muted: { color: colors.muted },
  offline: { borderRadius: 12, padding: 12, backgroundColor: '#FEF3C7' },
  spacer: { flex: 1 },
});
