import { useLocalSearchParams } from 'expo-router';
import { SavedRideScreen } from '../../../screens/SavedRideScreen';

export default function SavedRideRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SavedRideScreen key={id} id={id} />;
}
