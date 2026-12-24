import { formatDecimalFa, ROUTE_TAGS_FA, t, type CuratedRouteSummary } from '@ride/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { getAppDeps, useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useSession } from '../session/session';
import { colors, touch, type } from '../theme';
import { kmFa, ratingFa } from '../trips/format';
import { ErrorText, Screen } from '../ui';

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
        <Text style={type.body}>
          فهرست مسیرها اینترنت می‌خواهد. سفرهایی که ذخیره کرده‌ای در «سفرهای من» آفلاین باز می‌شوند.
        </Text>
      )}
      {online && routes.isPending && <Text style={type.body}>{t('common.loading')}</Text>}
      <ErrorText>{routes.isError ? errorFa(routes.error) : null}</ErrorText>
      {routes.data?.length === 0 && <Text style={type.body}>هنوز مسیری منتشر نشده.</Text>}
      {routes.data?.map((r) => (
        <RouteRow key={r.id} route={r} />
      ))}
    </Screen>
  );
}

function RouteRow({ route: r }: { route: CuratedRouteSummary }) {
  const router = useRouter();
  const difficulty = r.difficultyOverride ?? r.difficultyAuto;
  return (
    <Pressable
      testID={`route-${r.id}`}
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/routes/[id]', params: { id: r.id } })}
      style={styles.row}
    >
      {r.coverUrl && (
        <Image source={{ uri: getAppDeps().baseUrl + r.coverUrl }} style={styles.cover} />
      )}
      <View style={styles.text}>
        <Text style={type.title}>{r.title}</Text>
        <Text style={[type.body, styles.muted]}>
          {[
            r.distanceM !== null && kmFa(r.distanceM),
            difficulty !== null && `سختی ${formatDecimalFa(difficulty)}`,
            r.rating && ratingFa(r.rating),
            r.premium && 'ویژه',
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {r.tags.length > 0 && (
          <Text style={[type.body, styles.muted]}>
            {r.tags.map((x) => ROUTE_TAGS_FA[x]).join('، ')}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  row: {
    minHeight: touch.primary,
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  text: { gap: 4 },
  cover: { width: '100%', aspectRatio: 16 / 9, borderRadius: 12, backgroundColor: colors.border },
});
