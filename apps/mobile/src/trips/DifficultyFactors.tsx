import { StyleSheet, Text, View } from 'react-native';
import { colors, type } from '../theme';
import { FACTOR_FA } from './format';

/** What a difficulty is made of: a bar per part, «نامشخص» where we have no data. */
export function DifficultyFactors({
  factors,
}: {
  factors: readonly { key: string; sub: number | null }[];
}) {
  return factors.map((f) => (
    <View key={f.key} style={styles.factor} testID={`factor-${f.key}`}>
      <Text style={[type.body, styles.name]}>{FACTOR_FA[f.key] ?? f.key}</Text>
      {f.sub === null ? (
        <Text style={[type.body, styles.muted]}>نامشخص</Text>
      ) : (
        <View style={styles.bar}>
          <View style={[styles.fill, { width: `${Math.round(f.sub * 100)}%` }]} />
        </View>
      )}
    </View>
  ));
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  factor: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { width: 130 },
  bar: { flex: 1, height: 12, borderRadius: 6, backgroundColor: '#F4F4F5' },
  fill: { height: 12, borderRadius: 6, backgroundColor: colors.primary },
});
