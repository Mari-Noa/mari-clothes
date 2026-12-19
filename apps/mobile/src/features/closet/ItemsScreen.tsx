import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { getItems, photoSrc, type Item, type ItemFilters, type Options } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ChipRow, Field, label } from '../../ui';

type Props = {
  title: string;
  sectionId?: number;
  options: Options;
  onOpen: (item: Item) => void;
  onAdd: () => void;
  onBack: () => void;
};

/** A grid of items in one section (or the whole closet), with search and colour/season/tag filters. */
export function ItemsScreen({ title, sectionId, options, onOpen, onAdd, onBack }: Props) {
  const { theme } = useTheme();
  const [filters, setFilters] = useState<ItemFilters>({ section_id: sectionId });
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => getItems(filters).then(setItems, (e: Error) => setError(e.message)), 250);
    return () => clearTimeout(timer);
  }, [filters]);

  // A new photo is processed in the background: check again until it's ready.
  useEffect(() => {
    if (!items?.some((i) => i.photo_status === 'processing')) return;
    const timer = setTimeout(() => getItems(filters).then(setItems, () => {}), 2000);
    return () => clearTimeout(timer);
  }, [items, filters]);

  const pick = (key: 'color' | 'season' | 'tag', word: string) =>
    setFilters({ ...filters, [key]: filters[key] === word ? undefined : word });

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Button quiet title="‹ Back" onPress={onBack} />
        <Text style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
        <Button title="+ Add" onPress={onAdd} />
      </View>
      <Field
        label="Search"
        value={filters.q ?? ''}
        onChangeText={(q) => setFilters({ ...filters, q })}
        placeholder="Name"
      />
      <ChipRow>
        {options.colors.map((c) => (
          <Chip key={c} label={label(c)} selected={filters.color === c} onPress={() => pick('color', c)} />
        ))}
      </ChipRow>
      <ChipRow>
        {options.seasons.map((s) => (
          <Chip key={s} label={label(s)} selected={filters.season === s} onPress={() => pick('season', s)} />
        ))}
        {options.tags.map((t) => (
          <Chip key={t} label={label(t)} selected={filters.tag === t} onPress={() => pick('tag', t)} />
        ))}
      </ChipRow>
      {error && <Text style={{ color: theme.colors.danger }}>{error}</Text>}
      {!items && !error && <ActivityIndicator color={theme.colors.accent} />}
      {items?.length === 0 && (
        <Text style={{ color: theme.colors.muted }}>Nothing here yet. Tap “+ Add” to add your first item.</Text>
      )}
      <FlatList
        data={items ?? []}
        keyExtractor={(i) => String(i.id)}
        numColumns={3}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.grid}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.name}
            onPress={() => onOpen(item)}
            style={styles.cell}
          >
            <View style={[styles.thumb, { backgroundColor: theme.colors.background, borderRadius: theme.radius / 2 }]}>
              {item.thumb_url ? (
                <Image
                  source={{ uri: photoSrc(item.thumb_url) }}
                  style={[styles.thumb, { borderRadius: theme.radius / 2 }]}
                />
              ) : (
                <Text style={{ color: theme.colors.muted }}>
                  {item.photo_status === 'processing' ? 'Processing…' : 'No photo'}
                </Text>
              )}
            </View>
            <Text numberOfLines={1} style={{ color: theme.colors.text }}>
              {item.name}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 20, fontWeight: '600', flexShrink: 1 },
  grid: { gap: 12, paddingBottom: 32 },
  gridRow: { gap: 12 },
  cell: { flex: 1 / 3, gap: 4 },
  thumb: { width: '100%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
});
