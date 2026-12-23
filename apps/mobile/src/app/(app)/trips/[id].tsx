import { useLocalSearchParams } from 'expo-router';
import { TripScreen } from '../../../screens/TripScreen';

export default function TripRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TripScreen key={id} id={id} />;
}
