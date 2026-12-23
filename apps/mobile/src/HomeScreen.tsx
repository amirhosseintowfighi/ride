import { formatJalaliDate, formatNumberFa, t, type Me, type UserMotorcycle } from '@ride/shared';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { BigButton } from './BigButton';
import { colors, type } from './theme';

interface Props {
  me: Me | null;
  bikes: UserMotorcycle[];
  /** signed in, but the API can't be reached right now (D-029) */
  offline: boolean;
  now?: Date;
  onPlan: () => void;
  onTrips: () => void;
  onMap: () => void;
  onPacks: () => void;
  onGarage: () => void;
  onProfile: () => void;
  onSignOut: () => void;
  onOpenSpike: () => void;
}

export function HomeScreen({
  me,
  bikes,
  offline,
  now = new Date(),
  onPlan,
  onTrips,
  onMap,
  onPacks,
  onGarage,
  onProfile,
  onSignOut,
  onOpenSpike,
}: Props) {
  const bike = bikes[0];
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
            {bike.nickname ?? `${bike.model.make} ${bike.model.model}`} · باک{' '}
            {formatNumberFa(bike.tankL, { fractionDigits: 1 })} لیتر
          </Text>
        ) : (
          <Text style={[type.body, styles.muted]}>هنوز موتوری در گاراژ نیست.</Text>
        ))}
      <View style={styles.spacer} />
      <BigButton label="برنامه‌ریزی سفر" onPress={onPlan} testID="open-plan" />
      <BigButton label="نقشه" onPress={onMap} testID="open-map" />
      <BigButton label="سفرهای من" variant="secondary" onPress={onTrips} testID="open-trips" />
      <BigButton
        label="نقشه‌های آفلاین"
        variant="secondary"
        onPress={onPacks}
        testID="open-packs"
      />
      {!offline && (
        <>
          <BigButton label="گاراژ" variant="secondary" onPress={onGarage} testID="open-garage" />
          <BigButton
            label="پروفایل و همراه‌های اضطراری"
            variant="secondary"
            onPress={onProfile}
            testID="open-profile"
          />
        </>
      )}
      <BigButton
        label="آزمون‌های دستگاه"
        onPress={onOpenSpike}
        variant="secondary"
        testID="open-spike"
      />
      {!offline && (
        <BigButton label="خروج از حساب" onPress={onSignOut} variant="secondary" testID="sign-out" />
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
