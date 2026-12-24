import { useLocalSearchParams } from 'expo-router';
import { NavScreen } from '../../../screens/NavScreen';

export default function NavigateRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <NavScreen key={id} id={id} />;
}
