import {
  formatDecimalFa,
  formatNumberFa,
  ROUTE_TAGS_FA,
  routeWaypoints,
  SEASONS_FA,
  t,
  toPersianDigits,
  type CuratedRoute,
} from '@ride/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { getAppDeps, useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useSession } from '../session/session';
import { colors, type } from '../theme';
import { DifficultyFactors } from '../trips/DifficultyFactors';
import { useDraft } from '../trips/draft';
import { kmFa, ratingFa } from '../trips/format';
import { RouteMap } from '../trips/RouteMap';
import { BigButton, ErrorText, Row, Screen } from '../ui';
import { Fact } from '../ui/Fact';

export function RouteScreen({ id }: { id: string }) {
  const api = useApi();
  const online = useSession((s) => s.status) === 'online';
  const route = useQuery({
    queryKey: ['routes', id],
    queryFn: () => api.curatedRoute(id),
    enabled: online,
  });
  if (route.data) return <Detail route={route.data} />;
  return (
    <Screen title="مسیر" testID="route-screen">
      <Text style={type.body}>
        {!online ? 'این صفحه اینترنت می‌خواهد.' : route.isPending ? t('common.loading') : ''}
      </Text>
      <ErrorText>{route.isError ? errorFa(route.error) : null}</ErrorText>
    </Screen>
  );
}

function Detail({ route: r }: { route: CuratedRoute }) {
  const api = useApi();
  const router = useRouter();
  const lines = useMemo(() => [r.line], [r.line]);
  const { baseUrl } = getAppDeps();
  const difficulty = r.difficultyOverride ?? r.difficultyAuto;

  const ride = () => {
    const points = routeWaypoints(r.line);
    const names = points.map((_, i) =>
      i === 0
        ? 'شروع مسیر'
        : i === points.length - 1
          ? 'پایان مسیر'
          : `نقطه‌ی ${toPersianDigits(i + 1)}`,
    );
    useDraft.getState().setPoints(
      points.map((p, i) => ({ ...p, name: names[i]! })),
      r.title,
    );
    void api.startRoute(r.id).catch(() => {}); // only a count
    router.push('/plan');
  };

  return (
    <Screen title={r.title} testID="route-screen">
      {r.photos.map(
        (p) =>
          p.mediumUrl && (
            <Image
              key={p.id}
              source={{ uri: baseUrl + p.mediumUrl }}
              accessibilityLabel={p.caption ?? 'عکس مسیر'}
              style={[
                styles.photo,
                p.width && p.height ? { aspectRatio: p.width / p.height } : null,
              ]}
            />
          ),
      )}
      {r.summary && <Text style={type.body}>{r.summary}</Text>}
      <Text style={[type.body, styles.muted]}>
        {[
          r.premium ? 'ویژه' : '',
          r.tags.map((x) => ROUTE_TAGS_FA[x]).join('، '),
          r.seasons.length ? `بهترین فصل: ${r.seasons.map((x) => SEASONS_FA[x]).join('، ')}` : '',
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {!r.locked && <RouteMap lines={lines} />}
      <Row>
        <Fact
          label="مسافت"
          value={r.distanceM === null ? '—' : kmFa(r.distanceM)}
          testID="route-distance"
        />
        <Fact
          label="سختی"
          value={
            difficulty === null ? '—' : `${formatDecimalFa(difficulty)} از ${formatNumberFa(10)}`
          }
          testID="route-difficulty"
        />
      </Row>
      <Text style={[type.body, styles.muted]} testID="route-difficulty-note">
        {r.difficultyOverride === null
          ? 'سختی خودکار از شکل و ارتفاع جاده حساب شده. فصل و هوا در آن نیست.'
          : `سختی را تیم رکاب تعیین کرده. ${
              r.difficultyAuto === null
                ? ''
                : `محاسبه‌ی خودکار: ${formatDecimalFa(r.difficultyAuto)}`
            }`}
      </Text>
      <View style={styles.factors}>
        <DifficultyFactors factors={r.difficultyBreakdown.filter((f) => f.key !== 'season')} />
      </View>
      <Text style={type.body} testID="route-heights">
        {r.elevGainM === null || r.maxAltitudeM === null
          ? 'ارتفاع این مسیر را نمی‌دانیم.'
          : `${formatNumberFa(r.elevGainM)} متر سربالایی، بلندترین نقطه ${formatNumberFa(r.maxAltitudeM)} متر`}
      </Text>
      {r.source === 'seed' && (
        <Text style={styles.note} testID="route-seed-note">
          این مسیر نمونه از روی جاده‌های OpenStreetMap ساخته شده و تیم رکاب هنوز آن را نرفته است.
          وضع جاده را پیش از رفتن بپرس.
        </Text>
      )}
      {r.locked ? (
        <>
          <Text style={styles.note} testID="route-locked">
            این مسیر ویژه است. خط مسیر و بردن آن به برنامه‌ریز اشتراک می‌خواهد.
          </Text>
          <BigButton
            label="دیدن اشتراک"
            onPress={() => router.push('/premium')}
            testID="open-premium"
          />
        </>
      ) : (
        <>
          <BigButton label="این مسیر را برو" onPress={ride} testID="ride-route" />
          <Text style={[type.body, styles.muted]}>
            برنامه‌ریز از نقطه‌های همین مسیر رد می‌شود، ولی بین آن‌ها ممکن است راه کمی فرق کند.
          </Text>
        </>
      )}
      <Text style={type.title} testID="route-rating">
        {ratingFa(r.rating)}
      </Text>
      <BigButton
        label="نظرها و امتیاز دادن"
        variant="secondary"
        onPress={() =>
          router.push({
            pathname: '/reviews/[kind]/[id]',
            params: { kind: 'routes', id: r.id, name: r.title },
          })
        }
        testID="open-reviews"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  photo: { width: '100%', aspectRatio: 3 / 2, borderRadius: 12, backgroundColor: colors.border },
  factors: { gap: 8 },
  note: { ...type.body, padding: 12, borderRadius: 12, backgroundColor: '#FEF3C7' },
});
