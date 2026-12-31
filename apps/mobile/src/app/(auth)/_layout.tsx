import { Stack } from 'expo-router';
import { useTheme } from '../../design/theme';

// a guard redirect or a stale deep link into this group starts at sign-in, never at verify
export const unstable_settings = { anchor: 'sign-in' };

export default function AuthLayout() {
  const { c } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />;
}
