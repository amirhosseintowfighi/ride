import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { HomeScreen } from './src/HomeScreen';
import { SpikeScreen } from './src/spike/SpikeScreen';

// RTL is forced natively via app.json (expo-localization: supportsRTL/forcesRTL), so layout is
// mirrored from the first frame without an I18nManager reload. Fonts are embedded at build time
// by the expo-font config plugin (no runtime download).
export default function App() {
  const [screen, setScreen] = useState<'home' | 'spike'>('home');
  return (
    <>
      <StatusBar style="dark" />
      {screen === 'home' ? (
        <HomeScreen onOpenSpike={() => setScreen('spike')} />
      ) : (
        <SpikeScreen onBack={() => setScreen('home')} />
      )}
    </>
  );
}
