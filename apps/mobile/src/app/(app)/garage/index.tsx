import { useLocalSearchParams } from 'expo-router';
import { GarageScreen } from '../../../screens/GarageScreen';

export default function Garage() {
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>();
  return <GarageScreen onboarding={onboarding === '1'} />;
}
