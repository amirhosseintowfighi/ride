import { PreviewMark } from '../preview/PreviewMark';
import type { Ad, AdSlot as Slot } from '@ride/shared';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { radius, space, target } from '@ride/ui';
import { useCallback, useRef } from 'react';
import { Linking, Pressable, View, type HostInstance } from 'react-native';
import { useStore } from 'zustand';
import { getAppDeps, useApi } from '../AppContext';
import { useSession } from '../session/session';
import { themed, Txt } from '../design/theme';
import { inView } from './inView';
import { PaidBadge } from './PaidBadge';

const LOOK_MS = 1000;

/**
 * One labelled text ad at the end of a page that is read standing still. Never while a ride is
 * being recorded, whatever page is open, so it can't meet the crash countdown either (D-056).
 * It takes no room until there is an ad, and it is the last thing on the page, so nothing moves.
 */
export function AdSlot({ slot }: { slot: Slot }) {
  const api = useApi();
  const online = useSession((s) => s.status) === 'online';
  const recording = useStore(getAppDeps().recorder, (s) => s.active !== null);
  const allowed = online && !recording;
  const { data: ad } = useQuery({
    queryKey: ['ad', slot],
    queryFn: () => api.ad(slot),
    enabled: allowed,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  return allowed && ad ? <AdCard key={ad.id} slot={slot} ad={ad} /> : null;
}

function AdCard({ slot, ad }: { slot: Slot; ad: Ad }) {
  const api = useApi();
  const card = useRef<HostInstance>(null);
  const counted = useRef(false);
  const { id } = ad;
  const s = useStyles();

  // an ad below the fold has not been seen
  useFocusEffect(
    useCallback(() => {
      const timer = setInterval(() => {
        if (counted.current) return clearInterval(timer);
        void inView(card).then((yes) => {
          if (!yes || counted.current) return;
          counted.current = true;
          void api.adEvent(slot, id, 'view').catch(() => {});
        });
      }, LOOK_MS);
      return () => clearInterval(timer);
    }, [api, slot, id]),
  );

  const open = () => {
    void api.adEvent(slot, id, 'click').catch(() => {});
    void Linking.openURL(ad.url).catch(() => {});
  };
  return (
    <Pressable
      ref={card}
      testID="ad"
      accessibilityRole="link"
      accessibilityLabel={`تبلیغ از ${ad.advertiser}: ${ad.title}. در مرورگر باز می‌شود.`}
      onPress={open}
      style={s.card}
    >
      <View style={s.head}>
        <PaidBadge>تبلیغ</PaidBadge>
        <Txt tone="muted" style={s.name}>
          {ad.advertiser}
        </Txt>
      </View>
      {ad.sample && <PreviewMark />}
      <Txt as="h2">{ad.title}</Txt>
      {ad.body && <Txt>{ad.body}</Txt>}
    </Pressable>
  );
}

const useStyles = themed((c) => ({
  // away from the button above it: a tap with gloves must not land here
  card: {
    minHeight: target.ride,
    marginTop: space[4],
    gap: space[1],
    padding: space[3],
    borderWidth: 1,
    borderRadius: radius.card,
    borderColor: c.controlLine,
    backgroundColor: c.surface,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  name: { flex: 1 },
}));
