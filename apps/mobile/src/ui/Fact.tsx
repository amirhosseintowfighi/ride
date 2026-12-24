import { StyleSheet, Text, View } from 'react-native';
import { colors, type } from '../theme';

export function Fact({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View style={styles.fact}>
      <Text style={[type.body, styles.muted]}>{label}</Text>
      <Text style={type.title} testID={testID}>
        {value}
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({ fact: { flex: 1 }, muted: { color: colors.muted } });
