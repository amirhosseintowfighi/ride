import { useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useStore } from 'zustand';
import { getAppDeps, useApi } from '../../AppContext';
import { watchForCrash } from '../../safety/crash';
import { flushFills } from '../../rides/fills';
import { keepFuelLogs } from '../../screens/FuelScreen';
import { SafetyNoticeScreen } from '../../screens/SafetyNoticeScreen';
import { useSession } from '../../session/session';
import { colors } from '../../theme';

const RECORDER_MS = 1000;

export default function AppLayout() {
  const { recorder, fills, notice, shake, crashSetting } = getAppDeps();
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

  // the setting is chosen before a ride starts, so it is read once per ride
  const recording = useStore(recorder, (s) => s.active !== null);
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
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
  );
}
