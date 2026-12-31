import { toPersianDigits } from '@ride/shared';
import { target } from '@ride/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon } from '../design/art';
import { useTheme } from '../design/theme';

function Star({ on, size }: { on: boolean; size: number }) {
  const { c } = useTheme();
  return <Icon name="star" size={size} color={on ? c.accent : c.muted} filled={on} />;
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
    minWidth: target.app,
    minHeight: target.app,
    flexGrow: 1,
    flexShrink: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
