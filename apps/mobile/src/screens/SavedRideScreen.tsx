import { LogReader, toGpx } from '@ride/ride';
import { formatNumberFa, formatTehranTime } from '@ride/shared';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { AdSlot } from '../ads/AdSlot';
import { getAppDeps } from '../AppContext';
import { RideCard } from '../rides/RideCard';
import { calibrationFa, clockFa, fuelRangeFa, kmExactFa, kphFa } from '../rides/format';
import type { ViewElement } from '../rides/share';
import { colors, type } from '../theme';
import { ElevationChart } from '../trips/ElevationChart';
import { RouteMap } from '../trips/RouteMap';
import { BigButton, ErrorText, Row, Screen } from '../ui';
import { Fact } from '../ui/Fact';

/** A recorded ride. Everything comes from this phone. */
export function SavedRideScreen({ id }: { id: string }) {
  const router = useRouter();
  const { rides, share } = getAppDeps();
  const [ride] = useState(() => rides.get(id));
  const card = useRef<ViewElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  if (!ride) {
    return (
      <Screen title="سفر" testID="ride-missing">
        <Text style={type.body}>این سفر روی گوشی نیست.</Text>
      </Screen>
    );
  }
  const act = (run: () => Promise<void>) => {
    setError(null);
    run().catch(() => setError('فرستادن انجام نشد. دوباره امتحان کن.'));
  };
  const shareGpx = () =>
    act(async () => {
      const reader = new LogReader();
      reader.push(rides.log(id));
      const { segments } = reader.engine.stats();
      if (!segments.length) throw new Error('no track');
      const day = new Date(ride.startedAt).toISOString().slice(0, 16).replace(/[T:]/g, '-');
      await share.text(
        `rekab-${day}.gpx`,
        toGpx({ name: ride.title, startedAt: ride.startedAt, segments }),
        'application/gpx+xml',
      );
    });

  return (
    <Screen title={ride.title} testID="saved-ride">
      <RouteMap lines={ride.lines} />
      <Row>
        <Fact label="مسافت" value={kmExactFa(ride.distanceM)} testID="saved-distance" />
        <Fact label="در حرکت" value={clockFa(ride.movingS)} testID="saved-moving" />
      </Row>
      <Row>
        <Fact label="میانگین سرعت" value={kphFa(ride.avgKph)} testID="saved-avg" />
        <Fact label="بیشترین سرعت" value={kphFa(ride.maxKph)} testID="saved-max" />
      </Row>
      <Text style={type.body}>
        از {formatTehranTime(new Date(ride.startedAt))} تا{' '}
        {formatTehranTime(new Date(ride.endedAt))} · کل زمان {clockFa(ride.elapsedS)}
      </Text>
      {ride.gaps > 0 && (
        <Text style={[type.body, styles.muted]} testID="saved-gaps">
          GPS {formatNumberFa(ride.gaps)} بار قطع شد. {kmExactFa(ride.gapM)} از مسافت خط مستقیم حساب
          شده است.
        </Text>
      )}
      {ride.profile ? (
        <>
          <Text style={styles.bold} accessibilityRole="header">
            ارتفاع
          </Text>
          <ElevationChart {...ride.profile} />
          <Text style={type.body} testID="saved-heights">
            صعود {formatNumberFa(ride.gainM!)} متر · از {formatNumberFa(ride.minAltM!)} تا{' '}
            {formatNumberFa(ride.maxAltM!)} متر
          </Text>
        </>
      ) : (
        <Text style={[type.body, styles.muted]}>گوشی ارتفاع را ثبت نکرده است.</Text>
      )}
      {ride.fuel && (
        <Text style={type.body} testID="saved-fuel">
          بنزین (تخمینی): {fuelRangeFa(ride.fuel)} · {calibrationFa(ride.fuel.calibrated)}. باد و
          جنس جاده در آن حساب نشده است.
        </Text>
      )}
      <RideCard ride={ride} ref={card} />
      <Text style={[type.body, styles.muted]}>
        عکس و فایل GPX شروع و پایان مسیرت را نشان می‌دهند. اگر از خانه راه افتاده‌ای، حواست باشد
        برای چه کسی می‌فرستی.
      </Text>
      <ErrorText>{error}</ErrorText>
      <BigButton
        label="فرستادن عکس"
        onPress={() => act(() => share.picture(card))}
        testID="share-card"
      />
      <BigButton
        variant="secondary"
        label="فرستادن فایل GPX"
        onPress={shareGpx}
        testID="share-gpx"
      />
      <BigButton
        variant="secondary"
        label={confirming ? 'حذف برای همیشه' : 'حذف سفر'}
        onPress={() => {
          if (!confirming) return setConfirming(true);
          rides.remove(id);
          router.replace('/rides');
        }}
        testID="delete-ride"
      />
      <AdSlot slot="ride_summary" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  bold: { ...type.title, fontSize: 20 },
});
