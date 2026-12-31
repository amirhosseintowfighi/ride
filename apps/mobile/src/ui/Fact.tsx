import { View } from 'react-native';
import { Txt } from '../design/theme';

/** `glass`: secondary text can't be read there */
export function Fact({
  label,
  value,
  glass,
  testID,
}: {
  label: string;
  value: string;
  glass?: boolean;
  testID?: string;
}) {
  return (
    <View style={{ flex: 1 }}>
      <Txt tone={glass ? 'ink' : 'muted'}>{label}</Txt>
      <Txt as="h2" testID={testID}>
        {value}
      </Txt>
    </View>
  );
}
