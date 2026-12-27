import type { ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { colors, touch, type } from '../theme';

export { BigButton } from '../BigButton';

export function Screen({
  title,
  children,
  testID,
}: {
  title: string;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      testID={testID}
    >
      <Text style={type.title} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </ScrollView>
  );
}

export function Field({
  label,
  error,
  ...input
}: TextInputProps & { label: string; error?: string | null }) {
  return (
    <View style={styles.field}>
      <Text style={type.body}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        {...input}
        style={[styles.input, error ? styles.inputError : null, input.style]}
      />
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function ErrorText({ children, testID }: { children: ReactNode; testID?: string }) {
  return children ? (
    <Text style={styles.error} accessibilityRole="alert" testID={testID}>
      {children}
    </Text>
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
  return (
    <View style={styles.field}>
      <Text style={type.body}>{label}</Text>
      <View style={styles.stepper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} کمتر`}
          style={styles.stepBtn}
          hitSlop={8}
          onPress={() => onChange(Math.max(min, value - step))}
        >
          <Text style={type.title}>−</Text>
        </Pressable>
        <Text style={[type.title, styles.stepValue]} testID={`${label}-value`}>
          {format(value)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} بیشتر`}
          style={styles.stepBtn}
          hitSlop={8}
          onPress={() => onChange(Math.min(max, value + step))}
        >
          <Text style={type.title}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 24, paddingTop: 56, gap: 16 },
  field: { gap: 6 },
  input: {
    minHeight: touch.min,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    fontFamily: type.body.fontFamily,
    fontSize: 22,
    color: colors.text,
    textAlign: 'right',
  },
  inputError: { borderColor: colors.danger },
  error: { ...type.body, color: colors.danger },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: {
    width: touch.min,
    height: touch.min,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: { minWidth: 120, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
});
