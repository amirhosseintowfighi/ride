import { reviewKindSchema } from '@ride/shared';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { ReviewsScreen } from '../../../../screens/ReviewsScreen';

export default function ReviewsRoute() {
  const p = useLocalSearchParams<{ kind: string; id: string; name?: string }>();
  const kind = reviewKindSchema.safeParse(p.kind);
  if (!kind.success) return <Redirect href="/" />;
  return <ReviewsScreen key={p.id} kind={kind.data} id={p.id} name={p.name ?? 'نظرها'} />;
}
