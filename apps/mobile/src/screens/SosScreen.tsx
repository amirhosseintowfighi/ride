import { formatNumberFa, formatTehranTime, toPersianDigits } from '@ride/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useStore } from 'zustand';
import { getAppDeps, useApi } from '../AppContext';
import { sosMessage, type Place } from '../safety/sms';
import { useSession } from '../session/session';
import { colors, type } from '../theme';
import { BigButton, ErrorText, Screen } from '../ui';
import { SOS_LIMITS_FA } from './SafetyNoticeScreen';

const localPhone = (e164: string) => `0${e164.slice(3)}`;

/** Where am I, and one tap to the SMS app. Works without a network and without an account answer. */
export function SosScreen() {
  const api = useApi();
  const { positions, recorder, sms } = getAppDeps();
  const online = useSession((s) => s.status) === 'online';
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.me(), enabled: online });
  const [here, setHere] = useState<Place | null>(null);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let stop = () => {};
    let gone = false;
    void positions.allow().then((ok) => {
      if (gone) return;
      if (!ok) return setDenied(true);
      stop = positions.watch((r) =>
        setHere({ lat: r.lat, lon: r.lon, t: r.t, accuracyM: r.accuracyM }),
      );
    });
    const clock = setInterval(() => setNow(Date.now()), 10_000);
    return () => {
      gone = true;
      stop();
      clearInterval(clock);
    };
  }, [positions]);

  // the ride being recorded may know a place already
  const ridden = useStore(recorder, (s) => s.last);
  const place: Place | null =
    here ?? (ridden && { lat: ridden.lat, lon: ridden.lon, t: ridden.t, accuracyM: ridden.acc });
  const contacts = me.data?.emergencyContacts ?? [];

  const send = async () => {
    setError(null);
    const opened = await sms
      .open(
        contacts.map((c) => c.phoneE164),
        sosMessage(me.data?.displayName ?? null, place),
      )
      .catch(() => false);
    if (!opened) setError('برنامه‌ی پیامک باز نشد. مختصات بالا را تلفنی بخوان.');
  };
  const call = (number: string) =>
    void Linking.openURL(`tel:${number}`).catch(() =>
      setError(`تماس برقرار نشد. خودت ${toPersianDigits(number)} را بگیر.`),
    );

  return (
    <Screen title="کمک" testID="sos-screen">
      {place ? (
        <View style={styles.place} testID="sos-place">
          <Text style={type.body}>عرض جغرافیایی</Text>
          <Text style={styles.number} testID="sos-lat" selectable>
            {formatNumberFa(place.lat, { fractionDigits: 5 })}
          </Text>
          <Text style={type.body}>طول جغرافیایی</Text>
          <Text style={styles.number} testID="sos-lon" selectable>
            {formatNumberFa(place.lon, { fractionDigits: 5 })}
          </Text>
          <Text style={[type.body, styles.muted]} testID="sos-when">
            ساعت {formatTehranTime(new Date(place.t))}
            {place.accuracyM !== null && ` · با خطای ${formatNumberFa(place.accuracyM)} متر`}
          </Text>
          {now - place.t > 120_000 && (
            <Text style={styles.old} testID="sos-old">
              این جای قبلی توست. جای تازه هنوز پیدا نشده.
            </Text>
          )}
        </View>
      ) : (
        <Text style={type.body} testID="sos-no-place">
          {denied
            ? 'رکاب اجازه‌ی دیدن جای تو را ندارد. از تنظیمات گوشی اجازه بده.'
            : 'در حال پیدا کردن جای تو… زیر آسمان باز بایست.'}
        </Text>
      )}
      <BigButton
        variant="danger"
        label="پیامک به همراه‌ها"
        disabled={!contacts.length}
        onPress={() => void send()}
        testID="sos-sms"
      />
      <ErrorText>{error}</ErrorText>
      {contacts.length ? (
        <Text style={type.body} testID="sos-contacts">
          به {contacts.map((c) => c.name).join('، ')}. متن آماده است، فقط «ارسال» را بزن.
        </Text>
      ) : (
        <Text style={type.body} testID="sos-no-contacts">
          همراه اضطراری ثبت نکرده‌ای. از «پروفایل» اضافه کن.
        </Text>
      )}
      <BigButton
        variant="secondary"
        label="تماس با اورژانس ۱۱۵"
        onPress={() => call('115')}
        testID="sos-call-115"
      />
      <BigButton
        variant="secondary"
        label="امداد هلال احمر ۱۱۲"
        onPress={() => call('112')}
        testID="sos-call-112"
      />
      {contacts.map((c) => (
        <BigButton
          key={c.phoneE164}
          variant="secondary"
          label={`تماس با ${c.name}`}
          onPress={() => call(localPhone(c.phoneE164))}
        />
      ))}
      <Text style={[type.body, styles.muted]} testID="sos-limits">
        {SOS_LIMITS_FA}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  place: { gap: 2, padding: 16, borderRadius: 16, borderWidth: 2, borderColor: colors.danger },
  number: { ...type.huge, fontSize: 40 },
  old: { ...type.body, color: colors.danger },
});
