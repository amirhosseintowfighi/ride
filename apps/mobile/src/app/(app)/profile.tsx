import { useLocalSearchParams } from 'expo-router';
import { ProfileScreen } from '../../screens/ProfileScreen';

export default function Profile() {
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>();
  return <ProfileScreen onboarding={onboarding === '1'} />;
}
