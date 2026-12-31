import { formatDecimalFa, ROUTE_TAGS_FA, t, type CuratedRouteSummary } from '@ride/shared';
import { radius, space } from '@ride/ui';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Image } from 'react-native';
import { getAppDeps, useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useSession } from '../session/session';
import { themed } from '../design/theme';
import { kmFa, ratingFa } from '../trips/format';
import { EmptyState, ErrorText, LinkCard, Screen, Txt } from '../ui';

export function RoutesScreen() {
  const api = useApi();
  const online = useSession((s) => s.status) === 'online';
  const routes = useQuery({
    queryKey: ['routes'],
    queryFn: () => api.curatedRoutes(),
    enabled: online,
  });
  return (
    <Screen title="مسیرهای پیشنهادی" testID="routes-screen">
      {!online && !routes.data && (
        <EmptyState art="offline">
          <Txt>
            فهرست مسیرها اینترنت می‌خواهد. سفرهایی که ذخیره کرده‌ای در «سفرهای من» آفلاین باز
            می‌شوند.
          </Txt>
        </EmptyState>
      )}
      {online && routes.isPending && <Txt>{t('common.loading')}</Txt>}
      <ErrorText>{routes.isError ? errorFa(routes.error) : null}</ErrorText>
      {routes.data?.length === 0 && (
        <EmptyState art="noRoutes">
          <Txt>هنوز مسیری منتشر نشده.</Txt>
        </EmptyState>
      )}
      {routes.data?.map((r) => (
        <RouteRow key={r.id} route={r} />
      ))}
    </Screen>
  );
}

function RouteRow({ route: r }: { route: CuratedRouteSummary }) {
  const router = useRouter();
  const s = useStyles();
  const difficulty = r.difficultyOverride ?? r.difficultyAuto;
  return (
    <LinkCard
      testID={`route-${r.id}`}
      onPress={() => router.push({ pathname: '/routes/[id]', params: { id: r.id } })}
    >
      {r.coverUrl && <Image source={{ uri: getAppDeps().baseUrl + r.coverUrl }} style={s.cover} />}
      <Txt as="h2">{r.title}</Txt>
      <Txt tone="muted">
        {[
          r.distanceM !== null && kmFa(r.distanceM),
          difficulty !== null && `سختی ${formatDecimalFa(difficulty)}`,
          r.rating && ratingFa(r.rating),
        ]
          .filter(Boolean)
          .join(' · ')}
      </Txt>
      {r.tags.length > 0 && (
        <Txt tone="muted">{r.tags.map((x) => ROUTE_TAGS_FA[x]).join('، ')}</Txt>
      )}
    </LinkCard>
  );
}

const useStyles = themed((c) => ({
  cover: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: radius.control,
    marginBottom: space[0],
    backgroundColor: c.line,
  },
}));
