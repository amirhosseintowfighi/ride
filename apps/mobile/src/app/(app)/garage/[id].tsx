import { useLocalSearchParams } from 'expo-router';
import { BikeFormScreen } from '../../../screens/BikeFormScreen';

export default function EditBike() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BikeFormScreen bikeId={id} />;
}
