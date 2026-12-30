import { useLocalSearchParams } from 'expo-router';
import { ThemeProvider } from '../../design/theme';
import { MapScreen } from '../../screens/MapScreen';

/** rekab://map?theme=dark works in development builds only; the screens turn dark in D3 */
export default function MapRoute() {
  const { q, theme } = useLocalSearchParams<{ q?: string; theme?: string }>();
  const night = __DEV__ && theme === 'dark';
  // a new search link starts a fresh search, even with the map already open
  const map = <MapScreen key={`${night} ${q ?? ''}`} initialQuery={q} />;
  return night ? <ThemeProvider name="dark">{map}</ThemeProvider> : map;
}
