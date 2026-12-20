import { useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';

import {
  addItem,
  cardPhoto,
  keepOriginalPhoto,
  photoSrc,
  removeBackground,
  updateItem,
  type Item,
  type ItemFields,
  type Options,
  type Photo,
  type Section,
} from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ChipRow, Display, FadeIn, Field, Kicker, swatches, Text, label } from '../../ui';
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
  const hadCutout = Boolean(item && (item.cutout_url || item.cutout_status === 'processing'));
  const [cutout, setCutout] = useState(item ? hadCutout : true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const c = theme.colors;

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
      if (!item) return onDone(await addItem(clean, photo, cutout));
      let saved = await updateItem(item.id, clean);
      if (cutout !== hadCutout) saved = await (cutout ? removeBackground(item.id) : keepOriginalPhoto(item.id));
      onDone(saved);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const shown = item && cardPhoto(item);
  const preview = photo?.uri ?? (shown ? photoSrc(shown) : null);
  const hasPhoto = Boolean(photo || item?.photo_status === 'ready');
  const step = (n: number, text: string) => (
    <View style={styles.step}>
      <Text style={[styles.stepNo, { backgroundColor: c.soft }]}>{n}</Text>
      <Display size={18}>{text}</Display>
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.form} showsVerticalScrollIndicator={false}>
        <View style={styles.back}>
          <Button quiet title="← Cancel" onPress={onCancel} />
        </View>
        <FadeIn>
          <Kicker>{item ? 'Change the details' : 'New in your closet'}</Kicker>
          <Display size={40}>{item ? 'Edit item' : 'Add an item'}</Display>
        </FadeIn>

        {step(1, 'The photo')}
        <View
          style={[
            styles.drop,
            { borderColor: c.muted, backgroundColor: preview ? c.tiles[0] : c.surface, borderRadius: theme.radius },
          ]}
        >
          {preview ? (
            <Image source={{ uri: preview }} style={styles.preview} accessibilityLabel="Photo of the item" />
          ) : (
            <View style={styles.dropEmpty}>
              <Display size={22}>Add a photo</Display>
              <Kicker>Lay it flat, in good light, on a plain background</Kicker>
            </View>
          )}
        </View>
        {!item && (
          <View style={styles.row}>
            <View style={styles.grow}>
              <Button kind="soft" title={photo ? 'Retake' : 'Take photo'} onPress={() => choose('camera')} />
            </View>
            <View style={styles.grow}>
              <Button kind="soft" title="From gallery" onPress={() => choose('library')} />
            </View>
          </View>
        )}

        {hasPhoto && (
          <View style={styles.cutout}>
            <Chip label="✂ Remove the background" selected={cutout} onPress={() => setCutout(!cutout)} />
            <Text style={[styles.cutoutNote, { color: c.muted }]}>
              {cutout
                ? 'Saved as a cut-out, a few seconds after you save. The original is kept too.'
                : 'Saved as the photo you took.'}
            </Text>
          </View>
        )}

        {step(2, 'Name')}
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
          placeholder="Levi's"
        />

        {step(3, 'Section')}
        <ChipRow wrap>
          {sections.map((s) => (
            <Chip
              key={s.id}
              label={s.name}
              selected={fields.section_id === s.id}
              onPress={() => setFields({ ...fields, section_id: s.id })}
            />
          ))}
        </ChipRow>

        {step(4, 'Details')}
        <Kicker>Colours</Kicker>
        {photo && fields.colors.length === 0 && (
          <Text style={[styles.cutoutNote, { color: c.muted }]}>
            Leave empty and the colours are read from the photo.
          </Text>
        )}
        <ChipRow wrap>
          {options.colors.map((col) => (
            <Chip
              key={col}
              label={label(col)}
              swatch={swatches[col]}
              selected={fields.colors.includes(col)}
              onPress={() => toggle('colors', col)}
            />
          ))}
        </ChipRow>
        <Kicker>Seasons</Kicker>
        <ChipRow wrap>
          {options.seasons.map((s) => (
            <Chip key={s} label={label(s)} selected={fields.seasons.includes(s)} onPress={() => toggle('seasons', s)} />
          ))}
        </ChipRow>
        <Kicker>Good for</Kicker>
        <ChipRow wrap>
          {options.tags.map((t) => (
            <Chip key={t} label={label(t)} selected={fields.tags.includes(t)} onPress={() => toggle('tags', t)} />
          ))}
        </ChipRow>
      </ScrollView>

      <View style={[styles.bar, { backgroundColor: c.background }]}>
        {error && (
          <Text accessibilityRole="alert" style={{ color: c.danger }}>
            {error}
          </Text>
        )}
        <Button
          title={busy ? 'Saving…' : item ? 'Save changes' : 'Add to my closet'}
          onPress={save}
          disabled={busy || !fields.name.trim()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cutout: { gap: 6, alignItems: 'flex-start' },
  cutoutNote: { fontSize: 13 },
  screen: { flex: 1 },
  form: { gap: 14, paddingBottom: 24, paddingRight: 8 },
  back: { alignSelf: 'flex-start', marginLeft: -12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  stepNo: {
    fontSize: 12,
    fontWeight: '700',
    width: 26,
    height: 26,
    lineHeight: 26,
    textAlign: 'center',
    borderRadius: 13,
  },
  drop: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    aspectRatio: 4 / 3,
    maxHeight: 420,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  dropEmpty: { alignItems: 'center', gap: 8, padding: 16 },
  preview: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, resizeMode: 'contain' },
  row: { flexDirection: 'row', gap: 10 },
  grow: { flex: 1 },
  bar: { gap: 8, paddingTop: 12, paddingBottom: 8 },
});
