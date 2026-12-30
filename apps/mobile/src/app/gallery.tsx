import { themes, type ThemeName } from '@ride/ui';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { GalleryScreen } from '../design/GalleryScreen';

/** rekab://gallery?theme=light, in development builds only */
export default function Gallery() {
  const { theme } = useLocalSearchParams<{ theme?: string }>();
  if (!__DEV__) return <Redirect href="/" />;
  const known = theme !== undefined && theme in themes ? (theme as ThemeName) : 'dark';
  return <GalleryScreen key={known} theme={known} />;
}
