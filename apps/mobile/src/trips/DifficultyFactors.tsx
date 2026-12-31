import { space } from '@ride/ui';
import { View } from 'react-native';
import { themed, Txt } from '../design/theme';
import { FACTOR_FA } from './format';

/** What a difficulty is made of: a bar per part, «نامشخص» where we have no data. */
export function DifficultyFactors({
  factors,
}: {
  factors: readonly { key: string; sub: number | null }[];
}) {
  const s = useStyles();
  return factors.map((f) => (
    <View key={f.key} style={s.factor} testID={`factor-${f.key}`}>
      <Txt style={s.name}>{FACTOR_FA[f.key] ?? f.key}</Txt>
      {f.sub === null ? (
        <Txt tone="muted">نامشخص</Txt>
      ) : (
        <View style={s.bar}>
          <View style={[s.fill, { width: `${Math.round(f.sub * 100)}%` }]} />
        </View>
      )}
    </View>
  ));
}

const useStyles = themed((c) => ({
  factor: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  name: { width: 112 },
  bar: { flex: 1, height: 8, borderRadius: 4, backgroundColor: c.line, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: c.accent },
}));
