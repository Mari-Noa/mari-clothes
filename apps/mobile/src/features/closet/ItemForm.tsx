import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  addItem,
  photoSrc,
  updateItem,
  type Item,
  type ItemFields,
  type Options,
  type Photo,
  type Section,
} from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ChipRow, Field, label } from '../../ui';
import { pickPhoto } from './pickPhoto';

type Props = {
  item?: Item;
  sectionId?: number;
  sections: Section[];
  options: Options;
  onDone: (item: Item) => void;
  onCancel: () => void;
};

/** Add a new item, or edit one (the photo can only be chosen when adding). */
export function ItemForm({ item, sectionId, sections, options, onDone, onCancel }: Props) {
  const { theme } = useTheme();
  const [fields, setFields] = useState<ItemFields>({
    name: item?.name ?? '',
    section_id: item?.section_id ?? sectionId ?? sections[0]?.id,
    brand: item?.brand ?? null,
    colors: item?.colors ?? [],
    seasons: item?.seasons ?? [],
    tags: item?.tags ?? [],
  });
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = (key: 'colors' | 'seasons' | 'tags', word: string) =>
    setFields({
      ...fields,
      [key]: fields[key].includes(word) ? fields[key].filter((w) => w !== word) : [...fields[key], word],
    });

  async function choose(source: 'camera' | 'library') {
    try {
      setPhoto(await pickPhoto(source));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const clean = { ...fields, name: fields.name.trim(), brand: fields.brand?.trim() || null };
      onDone(item ? await updateItem(item.id, clean) : await addItem(clean, photo));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const preview = photo?.uri ?? (item?.thumb_url ? photoSrc(item.thumb_url) : null);
  const heading = (text: string) => <Text style={{ color: theme.colors.muted }}>{text}</Text>;

  return (
    <ScrollView contentContainerStyle={styles.form}>
      <Text style={[styles.title, { color: theme.colors.text }]}>{item ? 'Edit item' : 'Add an item'}</Text>
      {preview && (
        <Image
          source={{ uri: preview }}
          style={[styles.preview, { borderRadius: theme.radius }]}
          accessibilityLabel="Photo of the item"
        />
      )}
      {!item && (
        <View style={styles.row}>
          <View style={styles.grow}>
            <Button quiet title="Take photo" onPress={() => choose('camera')} />
          </View>
          <View style={styles.grow}>
            <Button quiet title="Choose photo" onPress={() => choose('library')} />
          </View>
        </View>
      )}
      <Field
        label="Name"
        value={fields.name}
        onChangeText={(name) => setFields({ ...fields, name })}
        placeholder="Blue jeans"
      />
      <Field
        label="Brand (optional)"
        value={fields.brand ?? ''}
        onChangeText={(brand) => setFields({ ...fields, brand })}
      />
      {heading('Section')}
      <ChipRow>
        {sections.map((s) => (
          <Chip
            key={s.id}
            label={s.name}
            selected={fields.section_id === s.id}
            onPress={() => setFields({ ...fields, section_id: s.id })}
          />
        ))}
      </ChipRow>
      {heading('Colours')}
      <ChipRow>
        {options.colors.map((c) => (
          <Chip key={c} label={label(c)} selected={fields.colors.includes(c)} onPress={() => toggle('colors', c)} />
        ))}
      </ChipRow>
      {heading('Seasons')}
      <ChipRow>
        {options.seasons.map((s) => (
          <Chip key={s} label={label(s)} selected={fields.seasons.includes(s)} onPress={() => toggle('seasons', s)} />
        ))}
      </ChipRow>
      {heading('Good for')}
      <ChipRow>
        {options.tags.map((t) => (
          <Chip key={t} label={label(t)} selected={fields.tags.includes(t)} onPress={() => toggle('tags', t)} />
        ))}
      </ChipRow>
      {error && (
        <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
          {error}
        </Text>
      )}
      <Button title={busy ? 'Saving…' : 'Save'} onPress={save} disabled={busy || !fields.name.trim()} />
      <Button quiet title="Cancel" onPress={onCancel} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12, paddingBottom: 32 },
  title: { fontSize: 24, fontWeight: '600' },
  preview: { width: '100%', aspectRatio: 1, resizeMode: 'cover' },
  row: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
});
