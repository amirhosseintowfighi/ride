import {
  formatDecimalFa,
  formatNumberFa,
  ROUTE_TAGS_FA,
  routePoints,
  SEASONS_FA,
  t,
  type CuratedRoute,
} from '@ride/shared';
import { radius, scrim, space } from '@ride/ui';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { AdSlot } from '../ads/AdSlot';
import { getAppDeps, useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useSession } from '../session/session';
import { RouteStrip } from '../design/art';
import { Glass, GlassScene } from '../design/Glass';
import { themed, Txt, useTheme } from '../design/theme';
import { DifficultyFactors } from '../trips/DifficultyFactors';
import { useDraft } from '../trips/draft';
import { kmFa, ratingFa } from '../trips/format';
import { RouteMap } from '../trips/RouteMap';
import { BigButton, Card, ErrorText, Note, Screen } from '../ui';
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
      <Txt>
        {!online ? 'این صفحه اینترنت می‌خواهد.' : route.isPending ? t('common.loading') : ''}
      </Txt>
      <ErrorText>{route.isError ? errorFa(route.error) : null}</ErrorText>
    </Screen>
  );
}

function Detail({ route: r }: { route: CuratedRoute }) {
  const s = useStyles();
  const { name, c } = useTheme();
  const api = useApi();
  const router = useRouter();
  const lines = useMemo(() => [r.line], [r.line]);
  const { baseUrl } = getAppDeps();
  const difficulty = r.difficultyOverride ?? r.difficultyAuto;

  const ride = () => {
    useDraft.getState().setPoints(routePoints(r.line), r.title);
    void api.startRoute(r.id).catch(() => {}); // only a count
    router.push('/plan');
  };

  const [first, ...more] = r.photos.filter((p) => p.mediumUrl);
  /** a photo, or else the road itself; the two numbers float on it */
  const hero = (
    <GlassScene
      style={s.hero}
      background={
        first ? (
          <>
            <Image
              source={{ uri: baseUrl + first.mediumUrl }}
              accessibilityLabel={first.caption ?? 'عکس مسیر'}
              style={StyleSheet.absoluteFill}
            />
            <View
              style={[s.scrim, { backgroundColor: scrim[name === 'light' ? 'light' : 'dark'] }]}
            />
          </>
        ) : (
          <View style={{ flex: 1, padding: space[3], backgroundColor: c.surface }}>
            <RouteStrip line={r.line} heights={null} label="شکل مسیر" />
          </View>
        )
      }
    >
      <Glass style={s.chips}>
        <Fact
          glass
          label="مسافت"
          value={r.distanceM === null ? '—' : kmFa(r.distanceM)}
          testID="route-distance"
        />
        <Fact
          glass
          label="سختی"
          value={
            difficulty === null ? '—' : `${formatDecimalFa(difficulty)} از ${formatNumberFa(10)}`
          }
          testID="route-difficulty"
        />
      </Glass>
    </GlassScene>
  );
  return (
    <Screen title={r.title} hero={hero} testID="route-screen">
      {more.map((p) => (
        <Image
          key={p.id}
          source={{ uri: baseUrl + p.mediumUrl }}
          accessibilityLabel={p.caption ?? 'عکس مسیر'}
          style={[s.photo, p.width && p.height ? { aspectRatio: p.width / p.height } : null]}
        />
      ))}
      {r.summary && <Txt>{r.summary}</Txt>}
      <Txt tone="muted">
        {[
          r.tags.map((x) => ROUTE_TAGS_FA[x]).join('، '),
          r.seasons.length ? `بهترین فصل: ${r.seasons.map((x) => SEASONS_FA[x]).join('، ')}` : '',
        ]
          .filter(Boolean)
          .join(' · ')}
      </Txt>
      <RouteMap lines={lines} />
      <Card>
        <Txt tone="muted" testID="route-difficulty-note">
          {r.difficultyOverride === null
            ? 'سختی خودکار از شکل و ارتفاع جاده حساب شده. فصل و هوا در آن نیست.'
            : `سختی را تیم رکاب تعیین کرده. ${
                r.difficultyAuto === null
                  ? ''
                  : `محاسبه‌ی خودکار: ${formatDecimalFa(r.difficultyAuto)}`
              }`}
        </Txt>
        <View style={s.factors}>
          <DifficultyFactors factors={r.difficultyBreakdown.filter((f) => f.key !== 'season')} />
        </View>
        <Txt testID="route-heights">
          {r.elevGainM === null || r.maxAltitudeM === null
            ? 'ارتفاع این مسیر را نمی‌دانیم.'
            : `${formatNumberFa(r.elevGainM)} متر سربالایی، بلندترین نقطه ${formatNumberFa(r.maxAltitudeM)} متر`}
        </Txt>
      </Card>
      {r.source === 'seed' && (
        <Note testID="route-seed-note">
          این مسیر نمونه از روی جاده‌های OpenStreetMap ساخته شده و تیم رکاب هنوز آن را نرفته است.
          وضع جاده را پیش از رفتن بپرس.
        </Note>
      )}
      <BigButton label="این مسیر را برو" onPress={ride} testID="ride-route" />
      <Txt tone="muted">
        برنامه‌ریز از نقطه‌های همین مسیر رد می‌شود، ولی بین آن‌ها ممکن است راه کمی فرق کند.
      </Txt>
      <Txt as="h2" testID="route-rating">
        {ratingFa(r.rating)}
      </Txt>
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
      <AdSlot slot="route_detail" />
    </Screen>
  );
}

const useStyles = themed((c) => ({
  hero: { minHeight: 240, borderRadius: radius.card, justifyContent: 'flex-end' },
  /** only as far up as the glass reaches: the photo itself stays a photo */
  scrim: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 116 },
  chips: { flexDirection: 'row', gap: space[2], margin: space[2], padding: space[2] },
  photo: {
    width: '100%',
    aspectRatio: 3 / 2,
    borderRadius: radius.control,
    backgroundColor: c.line,
  },
  factors: { gap: space[1] },
}));
