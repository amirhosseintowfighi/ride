import { radius, space, target, type IconName } from '@ride/ui';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Icon } from '../design/art';
import { Glass } from '../design/Glass';
import { themed, Txt, useTheme } from '../design/theme';

/** What a tap on the map opens: the name on glass, everything else on something solid. */
export function MapSheet({
  icon,
  title,
  children,
  testID,
}: {
  icon: IconName;
  title: string;
  children: ReactNode;
  testID: string;
}) {
  const s = useStyles();
  const { c } = useTheme();
  return (
    <View style={s.sheet} testID={testID}>
      <Glass over="map" style={s.head}>
        <Icon name={icon} color={c.ink} />
        <Txt as="h2" style={s.title}>
          {title}
        </Txt>
      </Glass>
      <View style={s.body}>{children}</View>
    </View>
  );
}

const useStyles = themed((c) => ({
  sheet: { marginHorizontal: space[2], borderRadius: radius.sheet, overflow: 'hidden' },
  head: {
    borderRadius: 0,
    borderWidth: 0,
    minHeight: target.app,
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  title: { flex: 1 },
  body: { backgroundColor: c.surface, padding: space[3], paddingTop: space[2], gap: space[1] },
}));
