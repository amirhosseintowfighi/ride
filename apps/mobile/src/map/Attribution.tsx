import { glass, space } from '@ride/ui';
import type { ViewStyle } from 'react-native';
import { Txt, useTheme } from '../design/theme';
import { MAP_ATTRIBUTION } from './style';

/** On the map itself, where OpenStreetMap wants it. */
export function Attribution({ style }: { style?: ViewStyle }) {
  const { name } = useTheme();
  return (
    <Txt
      as="caption"
      style={[
        {
          alignSelf: 'flex-start',
          paddingHorizontal: space[1],
          borderRadius: 6,
          backgroundColor: name === 'light' ? glass.mapLight.fill : glass.hud.fill,
        },
        style,
      ]}
    >
      {MAP_ATTRIBUTION}
    </Txt>
  );
}
