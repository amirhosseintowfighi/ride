import { formatJalaliDate, formatNumberFa, t, type Me, type UserMotorcycle } from '@ride/shared';
import { StyleSheet, Text, View } from 'react-native';
import { BigButton } from './BigButton';
import { colors, type } from './theme';

interface Props {
  me: Me;
  bikes: UserMotorcycle[];
  now?: Date;
  onGarage: () => void;
  onProfile: () => void;
  onSignOut: () => void;
  onOpenSpike: () => void;
}

export function HomeScreen({
  me,
  bikes,
  now = new Date(),
  onGarage,
  onProfile,
  onSignOut,
  onOpenSpike,
}: Props) {
  const bike = bikes[0];
  return (
    <View style={styles.root}>
      <Text style={type.huge}>{t('app.name')}</Text>
      <Text style={[type.body, styles.muted]} testID="today">
        {formatJalaliDate(now)}
      </Text>
      <Text style={type.title} testID="greeting">
        {me.displayName ? `سلام ${me.displayName}` : 'سلام'}
      </Text>
      {bike ? (
        <Text style={type.body} testID="active-bike">
          {bike.nickname ?? `${bike.model.make} ${bike.model.model}`} · باک{' '}
          {formatNumberFa(bike.tankL, { fractionDigits: 1 })} لیتر
        </Text>
      ) : (
        <Text style={[type.body, styles.muted]}>هنوز موتوری در گاراژ نیست.</Text>
      )}
      <View style={styles.spacer} />
      <BigButton label="گاراژ" onPress={onGarage} testID="open-garage" />
      <BigButton
        label="پروفایل و همراه‌های اضطراری"
        variant="secondary"
        onPress={onProfile}
        testID="open-profile"
      />
      <BigButton
        label="آزمون‌های دستگاه"
        onPress={onOpenSpike}
        variant="secondary"
        testID="open-spike"
      />
      <BigButton label="خروج از حساب" onPress={onSignOut} variant="secondary" testID="sign-out" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 24, paddingTop: 72, backgroundColor: colors.bg, gap: 12 },
  muted: { color: colors.muted },
  spacer: { flex: 1 },
});
