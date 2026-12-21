import { useLocalSearchParams, useRouter } from 'expo-router';
import { SpikeScreen } from '../spike/SpikeScreen';

export default function Spike() {
  const router = useRouter();
  const { auto } = useLocalSearchParams<{ auto?: string }>();
  return (
    <SpikeScreen
      // a new deep link re-runs the checks from scratch
      key={auto ?? 'manual'}
      auto={auto}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
