import { useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useStore } from 'zustand';
import { getAppDeps, useApi } from '../../AppContext';
import { sponsorsQuery } from '../../ads/sponsors';
import { watchForCrash } from '../../safety/crash';
import { flushHazards } from '../../hazards/outbox';
import { flushFills } from '../../rides/fills';
import { flushTotals } from '../../rides/totals';
import { keepFuelLogs } from '../../screens/FuelScreen';
import { SafetyNoticeScreen } from '../../screens/SafetyNoticeScreen';
import { useSession } from '../../session/session';
import { useTheme } from '../../design/theme';

const RECORDER_MS = 1000;
const RETRY_MS = 30_000;

export default function AppLayout() {
  const { recorder, rides, fills, hazards, totals, sponsors, notice, shake, crashSetting } =
    getAppDeps();
  const { c } = useTheme();
  const router = useRouter();
  const api = useApi();
  const qc = useQueryClient();
  const online = useSession((s) => s.status) === 'online';

  // a ride goes on whichever screen is open; after a while in the background it catches up at once
  useEffect(() => {
    const report = (e: unknown) => console.warn('ride recorder', e);
    const sync = () => recorder.getState().sync().catch(report);
    recorder.getState().restore().catch(report);
    const timer = setInterval(() => void sync(), RECORDER_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void sync());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [recorder]);
  useEffect(() => {
    if (online) void flushFills(fills, api).then((answer) => answer && keepFuelLogs(qc, answer));
  }, [online, fills, api, qc]);
  useEffect(() => {
    if (online) void qc.prefetchQuery(sponsorsQuery(api, sponsors));
  }, [online, qc, api, sponsors]);
  const recording = useStore(recorder, (s) => s.active !== null);
  useEffect(() => {
    if (!online) return;
    const flush = () =>
      flushHazards(hazards, api).catch((e: unknown) => console.warn('hazard reports', e));
    void flush();
    // no connection for a moment doesn't sign the rider out, so nothing else would try again
    const timer = setInterval(() => void (hazards.load().length && flush()), RETRY_MS);
    return () => clearInterval(timer);
  }, [online, hazards, api]);
  useEffect(() => {
    if (online && !recording) void flushTotals(totals, rides.list(), api);
  }, [online, recording, totals, rides, api]);

  // the setting is chosen before a ride starts, so it is read once per ride
  useEffect(() => {
    if (!recording || !crashSetting.enabled()) return;
    return watchForCrash(recorder, shake, () => router.push('/crash'));
  }, [recording, recorder, shake, crashSetting, router]);

  const [accepted, setAccepted] = useState(() => notice.accepted());
  if (!accepted) {
    return (
      <SafetyNoticeScreen
        onAccept={() => {
          notice.accept();
          setAccepted(true);
        }}
      />
    );
  }
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />;
}
