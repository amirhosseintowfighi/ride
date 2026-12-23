import type { PackHit, PlaceCategory } from '@ride/shared';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, touch, type } from '../theme';
import { BigButton } from '../ui';

const SETTLEMENT_FA = {
  city: 'شهر',
  town: 'شهر',
  village: 'روستا',
  hamlet: 'آبادی',
} as const;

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

/** Full-screen search, in a downloaded pack or online. */
export function PlaceSearch<T extends SearchHit>({
  initialQuery = '',
  categories,
  search,
  onPick,
  onClose,
  emptyText = 'در این نقشه پیدا نشد.',
}: {
  initialQuery?: string;
  categories?: PlaceCategory[];
  search: (q: string) => Promise<T[]>;
  onPick: (h: T) => void;
  onClose: () => void;
  emptyText?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [result, setResult] = useState<{ query: string; hits: T[] } | null>(null);
  const latest = useRef(initialQuery);

  const run = (q: string) =>
    void search(q)
      .catch(() => [])
      .then((hits) => {
        if (latest.current === q) setResult({ query: q, hits }); // drop answers to older letters
      });
  const onType = (q: string) => {
    setQuery(q);
    latest.current = q;
    run(q);
  };
  const runInitial = useRef(() => initialQuery && run(initialQuery));
  useEffect(() => void runInitial.current(), []);

  return (
    <View style={styles.search} testID="search-panel">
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
        keyboardShouldPersistTaps="handled"
        data={result?.hits ?? []}
        keyExtractor={(h) => h.id}
        ListEmptyComponent={
          result && result.query.trim() ? (
            <Text style={[type.body, styles.muted]}>{emptyText}</Text>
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
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
});
