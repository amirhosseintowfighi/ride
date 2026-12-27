import type { Ad, AdSlot as Slot } from '@ride/shared';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Linking, Pressable, StyleSheet, Text, View, type HostInstance } from 'react-native';
import { useStore } from 'zustand';
import { getAppDeps, useApi } from '../AppContext';
import { useSession } from '../session/session';
import { colors, touch, type } from '../theme';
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
      style={styles.card}
    >
      <View style={styles.head}>
        <PaidBadge>تبلیغ</PaidBadge>
        <Text style={[type.body, styles.muted]}>{ad.advertiser}</Text>
      </View>
      <Text style={styles.title}>{ad.title}</Text>
      {ad.body && <Text style={type.body}>{ad.body}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // away from the button above it: a tap with gloves must not land here
  card: {
    minHeight: touch.primary,
    marginTop: 32,
    gap: 8,
    padding: 16,
    borderWidth: 1,
    borderRadius: 12,
    borderColor: colors.border,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  muted: { color: colors.muted, flex: 1 },
  title: { ...type.title, fontSize: 20 },
});
