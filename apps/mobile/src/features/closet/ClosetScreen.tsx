import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { addSection, getOptions, getSections, type Item, type Options, type Section } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Field } from '../../ui';
import { ItemForm } from './ItemForm';
import { ItemScreen } from './ItemScreen';
import { ItemsScreen } from './ItemsScreen';

type Page =
  | { name: 'sections' }
  | { name: 'items'; section?: Section }
  | { name: 'item'; item: Item; from: Page }
  | { name: 'form'; item?: Item; section?: Section; from: Page };

/** The closet: sections first, then the items in one, then one item. */
export function ClosetScreen() {
  const { theme } = useTheme();
  const [page, setPage] = useState<Page>({ name: 'sections' });
  const [sections, setSections] = useState<Section[] | null>(null);
  const [options, setOptions] = useState<Options | null>(null);
  const [newSection, setNewSection] = useState('');

  const reload = useCallback(() => getSections().then(setSections), []);
  useEffect(() => {
    reload();
    getOptions().then(setOptions);
  }, [reload]);

  if (!sections || !options) return <ActivityIndicator color={theme.colors.accent} />;

  if (page.name === 'form') {
    return (
      <ItemForm
        item={page.item}
        sectionId={page.section?.id}
        sections={sections}
        options={options}
        onCancel={() => setPage(page.from)}
        onDone={(item) => {
          reload();
          setPage(page.from.name === 'item' ? { ...page.from, item } : page.from);
        }}
      />
    );
  }
  if (page.name === 'item') {
    return (
      <ItemScreen
        item={page.item}
        sections={sections}
        onBack={() => setPage(page.from)}
        onEdit={() => setPage({ name: 'form', item: page.item, from: page })}
        onDeleted={() => {
          reload();
          setPage(page.from);
        }}
      />
    );
  }
  if (page.name === 'items') {
    return (
      <ItemsScreen
        key={page.section?.id ?? 'all'}
        title={page.section?.name ?? 'All items'}
        sectionId={page.section?.id}
        options={options}
        onBack={() => setPage({ name: 'sections' })}
        onAdd={() => setPage({ name: 'form', section: page.section, from: page })}
        onOpen={(item) => setPage({ name: 'item', item, from: page })}
      />
    );
  }

  const total = sections.reduce((n, s) => n + s.item_count, 0);
  return (
    <FlatList
      data={[{ id: 0, name: 'All items', custom: false, item_count: total } as Section, ...sections]}
      keyExtractor={(s) => String(s.id)}
      numColumns={2}
      columnWrapperStyle={styles.gridRow}
      contentContainerStyle={styles.grid}
      ListHeaderComponent={<Text style={[styles.title, { color: theme.colors.text }]}>My closet</Text>}
      renderItem={({ item: s }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => setPage({ name: 'items', section: s.id ? s : undefined })}
          style={[styles.card, { backgroundColor: theme.colors.surface, borderRadius: theme.radius }]}
        >
          <Text style={[styles.cardTitle, { color: theme.colors.text }]}>{s.name}</Text>
          <Text style={{ color: theme.colors.muted }}>{s.item_count === 1 ? '1 item' : `${s.item_count} items`}</Text>
        </Pressable>
      )}
      ListFooterComponent={
        <View style={styles.footer}>
          <Field label="New section" value={newSection} onChangeText={setNewSection} placeholder="Hats" />
          <Button
            quiet
            title="Add section"
            disabled={!newSection.trim()}
            onPress={() => addSection(newSection.trim()).then(() => (setNewSection(''), reload()))}
          />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '600', marginBottom: 12 },
  grid: { gap: 12, paddingBottom: 32 },
  gridRow: { gap: 12 },
  card: { flex: 1 / 2, padding: 16, gap: 4 },
  cardTitle: { fontSize: 16, fontWeight: '600' },
  footer: { gap: 8, marginTop: 12 },
});
