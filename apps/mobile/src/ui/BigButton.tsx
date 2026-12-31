import { radius, space, target, type IconName } from '@ride/ui';
import { Pressable } from 'react-native';
import { Icon } from '../design/art';
import { themed, Txt, useTheme } from '../design/theme';

/** Full width, a word and maybe an icon beside it. Taller and larger while riding. */
export function BigButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  testID,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  /** `inverse`: on a panel in the danger colour */
  variant?: 'primary' | 'secondary' | 'danger' | 'inverse';
  icon?: IconName;
  testID?: string;
  disabled?: boolean;
}) {
  const s = useStyles();
  const { name, c } = useTheme();
  const tone = {
    primary: 'accentInk',
    secondary: 'ink',
    danger: 'dangerInk',
    inverse: 'danger',
  } as const;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [s.base, s[variant], pressed && s.pressed, disabled && s.disabled]}
    >
      {icon && <Icon name={icon} size={name === 'ride' ? 32 : 24} color={c[tone[variant]]} />}
      <Txt as={name === 'ride' ? 'h1' : 'h2'} tone={tone[variant]} style={s.label}>
        {label}
      </Txt>
    </Pressable>
  );
}

const useStyles = themed((c, name) => ({
  base: {
    minHeight: name === 'ride' ? target.ride : target.app,
    borderRadius: radius.control,
    flexDirection: 'row',
    gap: space[1],
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    alignSelf: 'stretch',
  },
  primary: { backgroundColor: c.accent },
  danger: { backgroundColor: c.danger },
  inverse: { backgroundColor: c.dangerInk },
  secondary: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.controlLine },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
  label: { flexShrink: 1, textAlign: 'center' },
}));
