import { useLocalSearchParams } from 'expo-router';
import { RouteScreen } from '../../../screens/RouteScreen';

export default function CuratedRouteRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RouteScreen key={id} id={id} />;
}
