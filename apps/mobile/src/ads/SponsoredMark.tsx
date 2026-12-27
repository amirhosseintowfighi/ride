import { StyleSheet, Text, View } from 'react-native';
import { colors, type } from '../theme';
import { PaidBadge } from './PaidBadge';

/** On every place somebody paid for, wherever it is listed. */
export function SponsoredMark({ label }: { label: string }) {
  return (
    <View style={styles.row} testID="sponsored-mark">
      <PaidBadge>سپانسری</PaidBadge>
      <Text style={[type.body, styles.label]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { flex: 1, color: colors.muted },
});
