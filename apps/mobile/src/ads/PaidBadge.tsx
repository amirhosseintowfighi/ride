import { StyleSheet, Text } from 'react-native';
import { colors, type } from '../theme';

/** «تبلیغ» / «سپانسری»: the same look everywhere, unlike anything we recommend ourselves. */
export function PaidBadge({ children }: { children: string }) {
  return <Text style={styles.badge}>{children}</Text>;
}

const styles = StyleSheet.create({
  badge: {
    ...type.body,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderRadius: 6,
    borderColor: colors.text,
  },
});
