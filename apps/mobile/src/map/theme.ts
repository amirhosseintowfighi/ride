import type { MapTheme } from '@ride/ui';
import { useTheme } from '../design/theme';

/** The map follows the screen it is on. */
export const useMapTheme = (): MapTheme => (useTheme().name === 'light' ? 'light' : 'dark');
