import { toPersianDigits } from '@ride/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, touch } from '../theme';

const STAR = 'M12 2l2.95 6.6 7.05.75-5.25 4.8 1.45 7.1L12 17.7l-6.2 3.55 1.45-7.1L2 9.35l7.05-.75z';

function Star({ on, size }: { on: boolean; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={STAR}
        fill={on ? colors.primary : 'none'}
        stroke={on ? colors.primary : colors.muted}
        strokeWidth={1.5}
      />
    </Svg>
  );
}

export function Stars({ value }: { value: number }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${toPersianDigits(value)} از ۵ ستاره`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} on={n <= value} size={24} />
      ))}
    </View>
  );
}

/** Five big buttons; the row fills from the first star to the chosen one. */
export function StarPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          testID={`star-${n}`}
          accessibilityRole="radio"
          accessibilityLabel={`${toPersianDigits(n)} ستاره`}
          accessibilityState={{ checked: n === value }}
          onPress={() => onChange(n)}
          style={styles.button}
        >
          <Star on={n <= value} size={48} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  button: {
    minWidth: touch.min,
    minHeight: touch.min,
    flexGrow: 1,
    flexShrink: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
