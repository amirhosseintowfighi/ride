import { SETTLEMENT_FA, type PackHit, type PlaceCategory } from '@ride/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SponsoredMark } from '../ads/SponsoredMark';
import { useSponsors } from '../ads/sponsors';
import { colors, touch, type } from '../theme';
import { BigButton } from '../ui';

export type SearchHit =
  | PackHit
  | { kind: 'online'; id: string; name: string; lat: number; lon: number; detail: string | null };

/** «شهر», «پمپ‌بنزین»…: what a result is, since a town and an attraction can share a name */
export const kindFa = (hit: SearchHit, categories: PlaceCategory[] = []) =>
  hit.kind === 'settlement'
    ? SETTLEMENT_FA[hit.settlement]
    : hit.kind === 'online'
      ? hit.detail
      : (categories.find((c) => c.key === hit.place.category)?.nameFa ?? '');

interface Result<T> {
  query: string;
  hits: T[];
  state: 'waiting' | 'done' | 'failed';
}

/** Full-screen search, in a downloaded pack or online. */
export function PlaceSearch<T extends SearchHit>({
  initialQuery = '',
  categories,
  search,
  more,
  onPick,
  onClose,
  emptyText = 'در این نقشه پیدا نشد.',
}: {
  initialQuery?: string;
  categories?: PlaceCategory[];
  search: (q: string) => Promise<T[]>;
  /** slower results to add below; null = nothing more to ask */
  more?: (q: string, found: T[]) => Promise<T[] | null>;
  onPick: (h: T) => void;
  onClose: () => void;
  emptyText?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [result, setResult] = useState<Result<T> | null>(null);
  const latest = useRef(initialQuery);
  const { labelsIn, seen } = useSponsors();
  const labels = useMemo(() => labelsIn((result?.hits ?? []).map((h) => h.id)), [labelsIn, result]);
  const reported = useRef(new Set<string>());
  // FlatList wants the same function for as long as it lives
  const onShown = useRef((_ids: string[]) => {});
  useEffect(() => {
    onShown.current = (ids) => {
      const paid = ids.filter((id) => labels.has(id) && !reported.current.has(id));
      paid.forEach((id) => reported.current.add(id));
      if (paid.length) seen('view', paid);
    };
  });
  const [onViewable] = useState(
    () => (e: { viewableItems: { item: T }[] }) =>
      onShown.current(e.viewableItems.map((v) => v.item.id)),
  );

  const run = async (q: string) => {
    const show = (hits: T[], state: Result<T>['state']) => {
      if (latest.current === q) setResult({ query: q, hits, state }); // drop answers to older letters
    };
    const hits = await search(q).catch(() => []);
    if (!more) return show(hits, 'done');
    show(hits, 'waiting');
    try {
      show([...hits, ...((await more(q, hits)) ?? [])], 'done');
    } catch {
      show(hits, 'failed');
    }
  };
  const onType = (q: string) => {
    setQuery(q);
    latest.current = q;
    void run(q);
  };
  const runInitial = useRef(() => (initialQuery ? run(initialQuery) : undefined));
  useEffect(() => void runInitial.current(), []);

  // It covers the map: VoiceOver must not find the buttons behind it (iOS only). On Android
  // `collapsable` keeps the children inside this view, where scripts/layout-check.py looks for them.
  return (
    <View style={styles.search} testID="search-panel" accessibilityViewIsModal collapsable={false}>
      <TextInput
        autoFocus
        value={query}
        onChangeText={onType}
        placeholder="شهر، روستا، پمپ‌بنزین…"
        placeholderTextColor={colors.muted}
        accessibilityLabel="جست‌وجو در نقشه"
        testID="search-input"
        style={styles.input}
      />
      <FlatList
        style={styles.root}
        testID="search-results"
        onViewableItemsChanged={onViewable}
        keyboardShouldPersistTaps="handled"
        data={result?.hits ?? []}
        keyExtractor={(h) => h.id}
        ListEmptyComponent={
          result?.state === 'done' && result.query.trim() ? (
            <Text style={[type.body, styles.muted]}>{emptyText}</Text>
          ) : undefined
        }
        ListFooterComponent={
          result?.state === 'failed' ? (
            <Text style={[type.body, styles.muted]} accessibilityRole="alert">
              جست‌وجوی آنلاین جواب نداد. اینترنت را ببین و دوباره بنویس.
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => onPick(item)}
            style={styles.result}
            testID={`hit-${item.id}`}
          >
            <Text style={type.title}>{item.name}</Text>
            {kindFa(item, categories) && (
              <Text style={[type.body, styles.muted]}>{kindFa(item, categories)}</Text>
            )}
            {labels.has(item.id) && <SponsoredMark label={labels.get(item.id)!} />}
          </Pressable>
        )}
      />
      <BigButton label="بستن" variant="secondary" onPress={onClose} testID="close-search" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  muted: { color: colors.muted },
  search: {
    ...StyleSheet.absoluteFill,
    paddingTop: 48,
    padding: 12,
    gap: 12,
    backgroundColor: colors.bg,
  },
  input: {
    ...type.title,
    minHeight: touch.primary,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 16,
    paddingHorizontal: 16,
    textAlign: 'right',
  },
  result: {
    minHeight: touch.primary,
    justifyContent: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
});
