import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { addItem, getItems, type Item, type ItemFilters, type Options, type Section } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import {
  Button,
  Chip,
  ChipRow,
  Display,
  FadeIn,
  Field,
  Kicker,
  PressCard,
  swatches,
  Tag,
  Text,
  label,
  useToast,
} from '../../ui';
import { ItemPhoto } from './ItemPhoto';
import { pickPhotos } from './pickPhoto';
import { stepOf, UploadPanel, type Upload } from './UploadPanel';

type Props = {
  title: string;
  sectionId?: number;
  sections: Section[];
  options: Options;
  onOpen: (item: Item) => void;
  onAdd: () => void;
  onFinishDrafts: () => void; // fill in the details of the photos added with "Many photos"
  onBack: () => void;
};

// Photo heights vary from card to card, so the wall looks like a pinboard and not a spreadsheet.
const SHAPES = [3 / 4, 1, 4 / 5, 2 / 3, 5 / 6, 1];

/** A photo wall of the items in one section (or the whole closet), with search and filters. */
export function ItemsScreen({ title, sectionId, sections, options, onOpen, onAdd, onBack, onFinishDrafts }: Props) {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const [filters, setFilters] = useState<ItemFilters>({ section_id: sectionId });
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Draw a page of cards at a time and the next page as you scroll near the end, so a big closet stays quick.
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [filters]);

  useEffect(() => {
    const timer = setTimeout(() => getItems(filters).then(setItems, (e: Error) => setError(e.message)), 250);
    return () => clearTimeout(timer);
  }, [filters]);

  // A new photo (and its cut-out) is made in the background: check again until it's ready.
  useEffect(() => {
    if (!items?.some((i) => i.photo_status === 'processing' || i.cutout_status === 'processing')) return;
    const timer = setTimeout(() => getItems(filters).then(setItems, () => {}), 2000);
    return () => clearTimeout(timer);
  }, [items, filters]);

  // Many photos at once: one item per photo, with no name (that's optional). The server cuts them out one by one.
  // The side panel follows each photo: uploading, then the server's photo and cut-out steps.
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [drafts, setDrafts] = useState<Item[]>([]); // the uploaded photos, as the server sees them now
  useEffect(() => {
    const live = (u: Upload) => drafts.find((d) => d.id === u.item?.id);
    if (!uploads.some((u) => !stepOf(u, live(u)).done)) return;
    const timer = setTimeout(() => getItems({ drafts: true }).then(setDrafts, () => {}), 2000);
    return () => clearTimeout(timer);
  }, [uploads, drafts]);
  const toast = useToast();
  const busy = uploads.some((u) => u.state === 'waiting' || u.state === 'uploading');
  const addMany = async () => {
    const photos = await pickPhotos();
    const section = sectionId ?? sections[0]?.id;
    if (!photos.length || !section) return;
    let list: Upload[] = photos.map((p) => ({ uri: p.uri, state: 'waiting' }));
    const update = (i: number, change: Partial<Upload>) => {
      list = list.map((u, n) => (n === i ? { ...u, ...change } : u));
      setUploads(list);
    };
    setUploads(list);
    for (const [i, photo] of photos.entries()) {
      update(i, { state: 'uploading' });
      try {
        const fields = { name: '', section_id: section, brand: null, colors: [], seasons: [], tags: [] };
        update(i, { state: 'sent', item: await addItem(fields, photo, true, true) }); // a draft until filled in
      } catch (e) {
        update(i, { state: 'failed' }); // one bad photo doesn't stop the rest
        toast((e as Error).message); // e.g. the closet is full
      }
      getItems({ drafts: true }).then(setDrafts, () => {});
    }
  };

  const pick = (key: 'color' | 'season' | 'tag', word: string) =>
    setFilters({ ...filters, [key]: filters[key] === word ? undefined : word });
  const filtering = Boolean(filters.q || filters.color || filters.season || filters.tag);

  const c = theme.colors;
  const cols = width > 900 ? 4 : width > 600 ? 3 : 2;
  const sectionName = (id: number) => sections.find((s) => s.id === id)?.name;
  // Deal the items into columns one by one, like laying photos on a table.
  const visible = (items ?? []).slice(0, shown);
  const columns = Array.from({ length: cols }, (_, col) => visible.filter((_, i) => i % cols === col));

  const card = (item: Item) => {
    const i = items!.indexOf(item);
    return (
      <FadeIn key={item.id} index={i}>
        <PressCard onPress={() => onOpen(item)} accessibilityLabel={item.name} style={styles.card}>
          <View
            style={[
              styles.photo,
              { aspectRatio: SHAPES[i % SHAPES.length], backgroundColor: c.tiles[i % c.tiles.length] },
            ]}
          >
            {item.thumb_url ? (
              <ItemPhoto item={item} />
            ) : item.photo_status === 'processing' ? (
              <>
                <ActivityIndicator color={c.accent} />
                <Kicker>Getting ready…</Kicker>
              </>
            ) : (
              <Kicker>{item.photo_status === 'failed' ? 'Photo failed' : 'No photo'}</Kicker>
            )}
          </View>
          <View style={styles.info}>
            <Text numberOfLines={1} style={styles.name}>
              {item.name}
            </Text>
            <View style={styles.meta}>
              <Text numberOfLines={1} style={[styles.sub, { color: c.muted }]}>
                {sectionId ? (item.brand ?? ' ') : sectionName(item.section_id)}
              </Text>
              {item.colors.slice(0, 4).map((col) => (
                <View
                  key={col}
                  style={[
                    styles.dot,
                    col === 'multicolor'
                      ? ({ backgroundImage: swatches.multicolor } as object)
                      : { backgroundColor: swatches[col] },
                  ]}
                />
              ))}
            </View>
          </View>
        </PressCard>
      </FadeIn>
    );
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={200}
        onScroll={({ nativeEvent: e }) => {
          const nearEnd = e.contentOffset.y + e.layoutMeasurement.height > e.contentSize.height - 800;
          if (nearEnd && items && shown < items.length) setShown(shown + PAGE);
        }}
      >
        <View style={styles.back}>
          <Button quiet title="← Closet" onPress={onBack} />
        </View>
        <FadeIn style={styles.header}>
          <Display size={width > 500 ? 40 : 32} style={styles.grow}>
            {title}
          </Display>
          {items && <Tag>{items.length === 1 ? '1 item' : `${items.length} items`}</Tag>}
        </FadeIn>

        <Field
          label="Search"
          value={filters.q ?? ''}
          onChangeText={(q) => setFilters({ ...filters, q })}
          placeholder="Jeans, Zara, linen…"
        />
        <ChipRow>
          {options.colors.map((col) => (
            <Chip
              key={col}
              label={label(col)}
              swatch={swatches[col]}
              selected={filters.color === col}
              onPress={() => pick('color', col)}
            />
          ))}
        </ChipRow>
        <ChipRow>
          {filtering && <Chip label="✕ Clear" selected onPress={() => setFilters({ section_id: sectionId })} />}
          {options.seasons.map((s) => (
            <Chip key={s} label={label(s)} selected={filters.season === s} onPress={() => pick('season', s)} />
          ))}
          {options.tags.map((t) => (
            <Chip key={t} label={label(t)} selected={filters.tag === t} onPress={() => pick('tag', t)} />
          ))}
        </ChipRow>

        {error && <Text style={{ color: c.danger }}>{error}</Text>}
        {!items && !error && <ActivityIndicator color={c.accent} />}
        {items?.length === 0 && (
          <FadeIn style={[styles.empty, { backgroundColor: c.soft, borderRadius: theme.radius }]}>
            <Display size={24}>{filtering ? 'Nothing matches' : 'Nothing here yet'}</Display>
            <Text style={{ color: c.muted }}>
              {filtering ? 'Try fewer filters.' : 'Take a photo of something you own to add it here.'}
            </Text>
            {!filtering && <Button title="Add your first item" onPress={onAdd} />}
          </FadeIn>
        )}

        <View style={styles.wall}>
          {columns.map((list, col) => (
            <View key={col} style={styles.column}>
              {list.map(card)}
            </View>
          ))}
        </View>
      </ScrollView>
      {uploads.length > 0 && (
        <UploadPanel uploads={uploads} items={drafts} onClose={() => setUploads([])} onFinish={onFinishDrafts} />
      )}
      <View style={styles.fab}>
        <View style={styles.lift}>
          <Button kind="soft" title="+ Many photos" onPress={addMany} disabled={busy} />
        </View>
        <View style={styles.lift}>
          <Button title="+ Add" onPress={onAdd} />
        </View>
      </View>
    </View>
  );
}

const PAGE = 40;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 14, paddingBottom: 96 },
  back: { alignSelf: 'flex-start', marginLeft: -8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  empty: { padding: 24, gap: 10, alignItems: 'flex-start' },
  wall: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  column: { flex: 1, gap: 12 },
  card: { padding: 0 },
  photo: { width: '100%', alignItems: 'center', justifyContent: 'center', gap: 6 },
  info: { paddingHorizontal: 12, paddingVertical: 10, gap: 3 },
  name: { fontSize: 14, fontWeight: '600' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sub: { flex: 1, fontSize: 12 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)' },
  fab: { position: 'absolute', right: 4, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  lift: { boxShadow: '0px 8px 20px rgba(40, 30, 30, 0.18)', borderRadius: 999 },
});
