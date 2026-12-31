import { radius, space, target, type IconName, type IllustrationName } from '@ride/ui';
import { useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  Switch,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Contour, Icon, Illustration } from '../design/art';
import { themed, Txt, useTheme, type Tone } from '../design/theme';

export { BigButton } from './BigButton';
export { Txt } from '../design/theme';

/** `hero` stands above the title; `art` puts the contour lines behind a screen with little text. */
export function Screen({
  title,
  hero,
  art,
  children,
  testID,
}: {
  title?: string;
  hero?: ReactNode;
  art?: boolean;
  children: ReactNode;
  testID?: string;
}) {
  const s = useStyles();
  return (
    <View style={s.flex}>
      <ScrollView
        style={s.screen}
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
        testID={testID}
      >
        {art && <Contour />}
        {hero}
        {title && (
          <Txt as="h1" accessibilityRole="header">
            {title}
          </Txt>
        )}
        {children}
      </ScrollView>
    </View>
  );
}

export function Card({
  children,
  style,
  testID,
}: {
  children: ReactNode;
  style?: ViewStyle;
  testID?: string;
}) {
  const s = useStyles();
  return (
    <View style={[s.card, style]} testID={testID}>
      {children}
    </View>
  );
}

/** One entry of a list that opens something. */
export function LinkCard({
  children,
  onPress,
  testID,
  label,
}: {
  children: ReactNode;
  onPress: () => void;
  testID?: string;
  label?: string;
}) {
  const s = useStyles();
  const { c } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.card, s.link, pressed && s.pressed]}
    >
      <View style={s.linkText}>{children}</View>
      <Icon name="next" color={c.muted} />
    </Pressable>
  );
}

const NOTES = {
  warning: { icon: 'warning', colour: 'warning' },
  danger: { icon: 'warning', colour: 'danger' },
  success: { icon: 'done', colour: 'success' },
  info: { icon: 'info', colour: 'info' },
} as const;

/** Something the rider must know: always an icon and words, never a colour alone. */
export function Note({
  kind = 'warning',
  children,
  alert,
  testID,
  style,
}: {
  kind?: keyof typeof NOTES;
  children: ReactNode;
  alert?: boolean;
  testID?: string;
  style?: ViewStyle;
}) {
  const s = useStyles();
  const { c } = useTheme();
  const { icon, colour } = NOTES[kind];
  return (
    <View style={[s.note, { borderColor: c[colour] }, style]}>
      <Icon name={icon} color={c[colour]} />
      <Txt style={s.flex} accessibilityRole={alert ? 'alert' : undefined} testID={testID}>
        {children}
      </Txt>
    </View>
  );
}

export function EmptyState({ art, children }: { art: IllustrationName; children: ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.empty}>
      <Contour />
      <Illustration name={art} style={s.drawing} />
      {children}
    </View>
  );
}

export function Field({
  label,
  error,
  ...input
}: TextInputProps & { label: string; error?: string | null }) {
  const s = useStyles();
  const { c } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={s.field}>
      <Txt>{label}</Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        selectionColor={c.accent}
        {...input}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={[s.input, focus && s.focus, error ? s.inputError : null, input.style]}
      />
      <ErrorText>{error}</ErrorText>
    </View>
  );
}

export function ErrorText({ children, testID }: { children: ReactNode; testID?: string }) {
  const s = useStyles();
  const { c } = useTheme();
  return children ? (
    <View style={s.error}>
      <Icon name="warning" color={c.danger} />
      <Txt tone="danger" style={s.flex} accessibilityRole="alert" testID={testID}>
        {children}
      </Txt>
    </View>
  ) : null;
}

/** Glove-friendly +/- control (no typing needed). */
export function Stepper({
  label,
  value,
  onChange,
  step,
  min,
  max,
  format,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step: number;
  min: number;
  max: number;
  format: (v: number) => string;
}) {
  const s = useStyles();
  const button = (name: string, icon: IconName, to: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${name}`}
      style={({ pressed }) => [s.stepBtn, pressed && s.pressed]}
      hitSlop={8}
      onPress={() => onChange(to)}
    >
      <Icon name={icon} size={28} />
    </Pressable>
  );
  return (
    <View style={s.field}>
      <Txt>{label}</Txt>
      <View style={s.stepper}>
        {button('کمتر', 'minus', Math.max(min, value - step))}
        <Txt as="h2" style={s.stepValue} testID={`${label}-value`}>
          {format(value)}
        </Txt>
        {button('بیشتر', 'plus', Math.min(max, value + step))}
      </View>
    </View>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={useStyles().row}>{children}</View>;
}

export function ToggleRow({
  label,
  children = label,
  value,
  onChange,
  testID,
}: {
  label: string;
  /** when more has to be said than the name of the switch */
  children?: ReactNode;
  value: boolean;
  onChange: (on: boolean) => void;
  testID: string;
}) {
  const s = useStyles();
  const { name, c } = useTheme();
  return (
    <View style={s.toggle}>
      <Txt style={s.flex}>{children}</Txt>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        trackColor={{ true: c.accent, false: c.controlLine }}
        thumbColor={name === 'light' ? c.surface : c.ink}
        ios_backgroundColor={c.surface}
        testID={testID}
      />
    </View>
  );
}

/** A pill that is on (solid accent) or off. */
export function Chip({
  label,
  on,
  onPress,
  testID,
  radio,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  testID: string;
  radio?: boolean;
}) {
  const s = useStyles();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={radio ? 'radio' : 'switch'}
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[s.chip, on && s.chipOn]}
    >
      <Txt tone={on ? 'accentInk' : 'ink'}>{label}</Txt>
    </Pressable>
  );
}

/** One of several cards; the chosen one has an accent edge and a tick. */
export function Choice({
  on,
  onPress,
  children,
  testID,
  label,
  radio,
  style,
}: {
  on: boolean;
  onPress: () => void;
  children: ReactNode;
  testID?: string;
  label?: string;
  radio?: boolean;
  style?: ViewStyle;
}) {
  const s = useStyles();
  const { c } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={radio ? 'radio' : 'button'}
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[s.choice, on && s.chosen, style]}
    >
      <View style={s.flex}>{children}</View>
      {on && <Icon name="check" color={c.accent} />}
    </Pressable>
  );
}

/** A small text button with an icon, for one entry of a list. */
export function IconButton({
  icon,
  label,
  text,
  tone = 'ink',
  onPress,
  testID,
}: {
  icon: IconName;
  /** for the screen reader, when the words beside the icon don't say it all */
  label?: string;
  text?: string;
  tone?: Extract<Tone, 'ink' | 'danger'>;
  onPress: () => void;
  testID?: string;
}) {
  const s = useStyles();
  const { c } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.iconButton, pressed && s.pressed]}
    >
      <Icon name={icon} color={c[tone]} />
      {text && <Txt tone={tone}>{text}</Txt>}
    </Pressable>
  );
}

const useStyles = themed((c) => ({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: c.bg },
  content: { flexGrow: 1, padding: space[4], paddingTop: 56, gap: space[3] },
  card: {
    backgroundColor: c.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: c.line,
    padding: space[3],
    gap: space[1],
  },
  link: { minHeight: target.ride, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  linkText: { flex: 1, gap: space[0] },
  pressed: { opacity: 0.7 },
  note: {
    flexDirection: 'row',
    gap: space[2],
    padding: space[2],
    borderRadius: radius.control,
    borderWidth: 1,
    backgroundColor: c.surface,
  },
  empty: { gap: space[3], paddingVertical: space[2], overflow: 'hidden' },
  drawing: { height: 180, alignSelf: 'center' },
  field: { gap: space[1] },
  input: {
    minHeight: target.app,
    borderWidth: 1,
    borderColor: c.controlLine,
    borderRadius: radius.control,
    backgroundColor: c.surface,
    paddingHorizontal: space[3],
    fontFamily: 'Vazirmatn-Regular',
    fontSize: 20,
    color: c.ink,
    textAlign: 'right',
  },
  focus: { borderWidth: 3, paddingHorizontal: space[3] - 2, borderColor: c.accentText },
  inputError: { borderColor: c.danger },
  error: { flexDirection: 'row', gap: space[1] },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  stepBtn: {
    width: target.app,
    height: target.app,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: c.controlLine,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: { flex: 1, textAlign: 'center' },
  row: { flexDirection: 'row', gap: space[2], alignItems: 'center' },
  toggle: { minHeight: target.app, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  chip: {
    minHeight: target.app,
    borderRadius: target.app / 2,
    paddingHorizontal: space[3],
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: c.controlLine,
    backgroundColor: c.surface,
  },
  chipOn: { backgroundColor: c.accent, borderColor: c.accent },
  choice: {
    minHeight: target.app,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    padding: space[2],
    paddingHorizontal: space[3],
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: c.controlLine,
    backgroundColor: c.surface,
  },
  chosen: { borderColor: c.accent, borderWidth: 2 },
  iconButton: {
    minWidth: target.app,
    minHeight: target.app,
    flexDirection: 'row',
    gap: space[0],
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
