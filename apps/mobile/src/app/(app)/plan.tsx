import { useLocalSearchParams } from 'expo-router';
import { PlanScreen } from '../../screens/PlanScreen';

export default function PlanRoute() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  // a new search link starts a fresh search, even with the planner already open
  return <PlanScreen key={q ?? ''} initialQuery={q} />;
}
