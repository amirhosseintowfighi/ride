import { SETTLEMENT_FA, type PackHit, type PlaceCategory } from '@ride/shared';
import { icons, radius, space, target, type IconName } from '@ride/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SponsoredMark } from '../ads/SponsoredMark';
import { useSponsors } from '../ads/sponsors';
import { Icon } from '../design/art';
import { themed, Txt, useTheme } from '../design/theme';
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

/** the icon of its category; a pin for towns and what we don't know */
export function kindIcon(hit: SearchHit, categories: PlaceCategory[] = []): IconName {
  const icon = hit.kind === 'place' && categories.find((c) => c.key === hit.place.category)?.icon;
  return icon && icon in icons ? (icon as IconName) : 'pin';
}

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
  const s = useStyles();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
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
    <View
      style={[s.search, { paddingTop: insets.top + space[1] }]}
      testID="search-panel"
      accessibilityViewIsModal
      collapsable={false}
    >
      <View style={s.field}>
        <Icon name="search" color={c.muted} />
        <TextInput
          autoFocus
          value={query}
          onChangeText={onType}
          selectionColor={c.accent}
          placeholder="شهر، روستا، پمپ‌بنزین…"
          placeholderTextColor={c.muted}
          accessibilityLabel="جست‌وجو در نقشه"
          testID="search-input"
          style={s.input}
        />
      </View>
      <FlatList
        style={s.root}
        testID="search-results"
        onViewableItemsChanged={onViewable}
        keyboardShouldPersistTaps="handled"
        data={result?.hits ?? []}
        keyExtractor={(h) => h.id}
        ListEmptyComponent={
          result?.state === 'done' && result.query.trim() ? (
            <Txt tone="muted">{emptyText}</Txt>
          ) : undefined
        }
        ListFooterComponent={
          result?.state === 'failed' ? (
            <Txt tone="muted" accessibilityRole="alert">
              جست‌وجوی آنلاین جواب نداد. اینترنت را ببین و دوباره بنویس.
            </Txt>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => onPick(item)}
            style={s.result}
            testID={`hit-${item.id}`}
          >
            <Icon name={kindIcon(item, categories)} color={c.accent} />
            <View style={s.words}>
              <Txt as="h2">{item.name}</Txt>
              {kindFa(item, categories) && <Txt tone="muted">{kindFa(item, categories)}</Txt>}
              {labels.has(item.id) && <SponsoredMark label={labels.get(item.id)!} />}
            </View>
          </Pressable>
        )}
      />
      <BigButton label="بستن" variant="secondary" onPress={onClose} testID="close-search" />
    </View>
  );
}

const useStyles = themed((c) => ({
  root: { flex: 1 },
  words: { flex: 1 },
  search: {
    ...StyleSheet.absoluteFill,
    padding: space[2],
    gap: space[2],
    backgroundColor: c.bg,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    minHeight: target.app,
    borderWidth: 1,
    borderColor: c.controlLine,
    borderRadius: radius.sheet,
    paddingHorizontal: space[3],
    backgroundColor: c.surface,
  },
  input: {
    flex: 1,
    minHeight: target.app,
    fontFamily: 'Vazirmatn-Regular',
    fontSize: 20,
    color: c.ink,
    textAlign: 'right',
  },
  result: {
    minHeight: target.ride,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingVertical: space[1],
    borderBottomWidth: 1,
    borderColor: c.line,
  },
}));
