import { formatJalaliDate, t } from '@ride/shared';
import { StyleSheet, Text, View } from 'react-native';
import { BigButton } from './BigButton';
import { colors, type } from './theme';

export function HomeScreen({
  now = new Date(),
  onOpenSpike,
}: {
  now?: Date;
  onOpenSpike: () => void;
}) {
  return (
    <View style={styles.root}>
      <Text style={type.huge}>{t('app.name')}</Text>
      <Text style={[type.body, styles.muted]}>{t('app.tagline')}</Text>
      <Text style={[type.body, styles.muted]} testID="today">
        {formatJalaliDate(now)}
      </Text>
      <View style={styles.spacer} />
      <BigButton
        label="آزمون‌های دستگاه"
        onPress={onOpenSpike}
        variant="secondary"
        testID="open-spike"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 24, paddingTop: 72, backgroundColor: colors.bg, gap: 8 },
  muted: { color: colors.muted },
  spacer: { flex: 1 },
});
