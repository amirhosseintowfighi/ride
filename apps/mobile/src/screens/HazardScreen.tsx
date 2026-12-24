import type { Reading } from '@ride/nav';
import { HAZARD_VOICE_MAX_S, HAZARDS_FA, SHIPPED_HAZARDS, type HazardType } from '@ride/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { getAppDeps, useApi } from '../AppContext';
import { errorFa } from '../errors';
import { HazardIcon } from '../hazards/HazardIcon';
import {
  addVoice,
  dropHazard,
  flushHazards,
  queueHazard,
  type QueuedHazard,
} from '../hazards/outbox';
import { watchGood } from '../hazards/position';
import type { VoiceRecording } from '../hazards/voiceNotes';
import { useSession } from '../session/session';
import { colors, touch, type } from '../theme';
import { BigButton, ErrorText, Screen } from '../ui';

/** a fix older than this is where the bike was, not where it is */
const FRESH_MS = 5000;

/** One tap on a picture and the hazard is reported. The voice note comes after, if at all. */
export function HazardScreen() {
  const { positions, hazards } = getAppDeps();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [chosen, setChosen] = useState<HazardType | null>(null);
  const [report, setReport] = useState<QueuedHazard | null>(null);
  const wanted = useRef<HazardType | null>(null);
  const fix = useRef<Reading | null>(null);

  const save = (kind: HazardType, at: Reading) => {
    wanted.current = null;
    setReport(queueHazard(hazards, kind, { lat: at.lat, lon: at.lon, headingDeg: at.headingDeg }));
  };
  useEffect(() => {
    let live = true;
    let stop = () => {};
    void positions.allow().then((ok) => {
      if (!live) return;
      setAllowed(ok);
      if (!ok) return;
      stop = watchGood(positions, (r) => {
        fix.current = r;
        if (wanted.current) save(wanted.current, r);
      });
    });
    return () => {
      live = false;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one watch for the life of the screen
  }, [positions]);

  if (report) return <Reported report={report} />;
  if (allowed === false)
    return (
      <Screen title="گزارش خطر" testID="hazard-denied">
        <Text style={type.body}>برای گزارش خطر، اجازه‌ی دسترسی به موقعیت لازم است.</Text>
        <BigButton label="تنظیمات گوشی" onPress={() => void Linking.openSettings()} />
      </Screen>
    );
  if (chosen)
    return (
      <Screen title={HAZARDS_FA[chosen]} testID="hazard-locating">
        <Text style={type.body}>
          دارم جایت را پیدا می‌کنم. همین که پیدا شد، گزارش خودش ثبت می‌شود.
        </Text>
        <BigButton
          label="برگشت"
          variant="secondary"
          onPress={() => {
            wanted.current = null;
            setChosen(null);
          }}
        />
      </Screen>
    );
  return (
    <Screen title="چه خطری؟" testID="hazard-screen">
      <View style={styles.grid}>
        {SHIPPED_HAZARDS.map((kind) => (
          <Pressable
            key={kind}
            testID={`hazard-${kind}`}
            accessibilityRole="button"
            accessibilityLabel={HAZARDS_FA[kind]}
            onPress={() => {
              if (fix.current && Date.now() - fix.current.t < FRESH_MS) {
                save(kind, fix.current);
              } else {
                wanted.current = kind;
                setChosen(kind);
              }
            }}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
          >
            <HazardIcon type={kind} />
            <Text style={styles.label}>{HAZARDS_FA[kind]}</Text>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

function Reported({ report }: { report: QueuedHazard }) {
  const router = useRouter();
  const api = useApi();
  const qc = useQueryClient();
  const { hazards } = getAppDeps();
  const online = useSession((s) => s.status) === 'online';
  const [state, setState] = useState<'sending' | 'sent' | 'known' | 'waiting'>(
    online ? 'sending' : 'waiting',
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!online) return;
    let live = true;
    void flushHazards(hazards, api).then((answers) => {
      if (!live) return;
      const mine = answers.get(report.id);
      setState(!mine ? 'waiting' : mine.id === report.id ? 'sent' : 'known');
      void qc.invalidateQueries({ queryKey: ['hazards'] });
    });
    return () => {
      live = false;
    };
  }, [online, hazards, api, report.id, qc]);

  const undo = async () => {
    const waiting = hazards.load().find((q) => q.id === report.id);
    dropHazard(hazards, report.id);
    try {
      if (state === 'sent' || waiting?.sent) await api.deleteHazard(report.id);
      void qc.invalidateQueries({ queryKey: ['hazards'] });
      router.back();
    } catch (e) {
      setError(errorFa(e));
    }
  };

  return (
    <Screen title={HAZARDS_FA[report.type]} testID="hazard-reported">
      <Text style={styles.done} testID="hazard-done" accessibilityRole="alert">
        {
          {
            sending: 'ثبت شد. دارم می‌فرستم…',
            sent: 'ثبت شد و الان روی نقشه‌ی بقیه هم هست. ممنون!',
            known: 'این خطر قبلاً گزارش شده بود. حالا تو هم تأییدش کردی. ممنون!',
            waiting: 'ثبت شد. اینترنت که وصل شد، خودش فرستاده می‌شود.',
          }[state]
        }
      </Text>
      <ErrorText>{error}</ErrorText>
      {state !== 'known' && <Voice report={report} />}
      <BigButton label="تمام" onPress={() => router.back()} testID="hazard-close" />
      {state !== 'known' && (
        <BigButton
          label="اشتباه شد، پاکش کن"
          variant="secondary"
          disabled={state === 'sending'}
          onPress={() => void undo()}
          testID="hazard-undo"
        />
      )}
    </Screen>
  );
}

function Voice({ report }: { report: QueuedHazard }) {
  const api = useApi();
  const { voiceNotes, hazards } = getAppDeps();
  const [state, setState] = useState<'idle' | 'recording' | 'saved' | 'denied' | 'failed'>('idle');
  const recording = useRef<VoiceRecording | null>(null);

  const stop = async (keep: boolean) => {
    const r = recording.current;
    recording.current = null;
    if (!r) return;
    const uri = await r.stop().catch(() => null);
    if (!keep) return;
    if (!uri) return setState('failed');
    addVoice(hazards, report, uri);
    setState('saved');
    void flushHazards(hazards, api);
  };
  useEffect(() => {
    if (state !== 'recording') return;
    const timer = setTimeout(() => void stop(true), HAZARD_VOICE_MAX_S * 1000);
    return () => clearTimeout(timer);
  });
  // leaving the screen lets go of the microphone
  useEffect(
    () => () => {
      void recording.current?.stop().catch(() => {});
      recording.current = null;
    },
    [],
  );
  const start = async () => {
    try {
      recording.current = await voiceNotes.record();
      setState(recording.current ? 'recording' : 'denied');
    } catch (e) {
      console.warn('voice note', e);
      setState('failed');
    }
  };

  if (state === 'recording')
    return (
      <BigButton
        label="دارم ضبط می‌کنم. تمام شد؟ بزن"
        variant="danger"
        onPress={() => void stop(true)}
        testID="voice-stop"
      />
    );
  if (state === 'saved')
    return (
      <Text style={type.body} testID="voice-sent">
        صدایت ثبت شد. بقیه بعد از بررسی آن را می‌شنوند.
      </Text>
    );
  return (
    <>
      {state === 'denied' && <ErrorText>اجازه‌ی میکروفون داده نشده. گزارشت ثبت است.</ErrorText>}
      {state === 'failed' && <ErrorText>صدا ضبط نشد. گزارشت ثبت است.</ErrorText>}
      <BigButton
        label="توضیح با صدا (اختیاری)"
        variant="secondary"
        onPress={() => void start()}
        testID="voice-start"
      />
    </>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    flexBasis: '45%',
    flexGrow: 1,
    minHeight: touch.primary * 1.75,
    padding: 12,
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    borderWidth: 3,
    borderColor: colors.text,
    backgroundColor: '#FACC15',
  },
  pressed: { opacity: 0.6 },
  label: { ...type.title, fontSize: 22, textAlign: 'center' },
  done: { ...type.body, padding: 12, borderRadius: 12, backgroundColor: '#DCFCE7' },
});
