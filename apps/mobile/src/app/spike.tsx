import { useRouter } from 'expo-router';
import { SpikeScreen } from '../spike/SpikeScreen';

export default function Spike() {
  const router = useRouter();
  return <SpikeScreen onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}
