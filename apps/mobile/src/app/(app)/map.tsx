import { useLocalSearchParams } from 'expo-router';
import { MapScreen } from '../../screens/MapScreen';

export default function MapRoute() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  // a new search link starts a fresh search, even with the map already open
  return <MapScreen key={q ?? ''} initialQuery={q} />;
}
