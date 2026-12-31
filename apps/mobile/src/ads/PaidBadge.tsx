import { space } from '@ride/ui';
import { themed, Txt } from '../design/theme';

/** «تبلیغ» / «سپانسری»: the same look everywhere, unlike anything we recommend ourselves. */
export function PaidBadge({ children }: { children: string }) {
  return (
    <Txt as="caption" style={useStyles().badge}>
      {children}
    </Txt>
  );
}

const useStyles = themed((c) => ({
  badge: {
    paddingHorizontal: space[1],
    borderWidth: 1,
    borderRadius: 6,
    borderColor: c.ink,
    backgroundColor: c.surface,
  },
}));
