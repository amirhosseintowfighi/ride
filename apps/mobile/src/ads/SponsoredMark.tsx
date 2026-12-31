import { space } from '@ride/ui';
import { View } from 'react-native';
import { Txt } from '../design/theme';
import { PaidBadge } from './PaidBadge';

/** On every place somebody paid for, wherever it is listed. */
export function SponsoredMark({ label }: { label: string }) {
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}
      testID="sponsored-mark"
    >
      <PaidBadge>سپانسری</PaidBadge>
      <Txt tone="muted" style={{ flex: 1 }}>
        {label}
      </Txt>
    </View>
  );
}
