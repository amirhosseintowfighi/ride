/**
 * Ride-mode UI constants (PLAN §1.4): gloves, sunlight, vibration.
 * Minimum touch target 64 dp; high contrast; few words.
 */
export const touch = { min: 64, primary: 80 } as const;

export const colors = {
  bg: '#FFFFFF',
  text: '#0A0A0A',
  muted: '#52525B',
  primary: '#C2410C', // deep orange: readable in direct sunlight on white
  primaryText: '#FFFFFF',
  danger: '#B91C1C',
  ok: '#15803D',
  border: '#D4D4D8',
} as const;

// Font family names = file names registered by the expo-font config plugin (Android).
export const fonts = { regular: 'Vazirmatn-Regular', bold: 'Vazirmatn-Bold' } as const;

export const type = {
  body: { fontFamily: fonts.regular, fontSize: 18, color: colors.text },
  title: { fontFamily: fonts.bold, fontSize: 28, color: colors.text },
  huge: { fontFamily: fonts.bold, fontSize: 48, color: colors.text },
} as const;
