import { useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';

import {
  addItem,
  cardPhoto,
  getItem,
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
import { CutoutEditor } from './CutoutEditor';
import { pickPhoto } from './pickPhoto';

type Props = {
  item?: Item;
  sectionId?: number;
  sections: Section[];
  options: Options;
  onDone: (item: Item) => void;
  onCancel: () => void;
  left?: number; // finishing "Many photos" drafts: how many still wait after this one
};

/** Add a new item, or edit one (the photo can only be chosen when adding). */
export function ItemForm({ item, sectionId, sections, options, onDone, onCancel, left = 0 }: Props) {
  const { theme } = useTheme();
  const [fields, setFields] = useState<ItemFields>({
    name: item?.named === false ? '' : (item?.name ?? ''), // an automatic name stays automatic
    section_id: item?.draft ? 0 : (item?.section_id ?? sectionId ?? sections[0]?.id), // a draft's section is a guess
    brand: item?.brand ?? null,
    colors: item?.colors ?? [],
    seasons: item?.seasons ?? [],
    tags: item?.tags ?? [],
    warmth: item?.warmth ?? null,
    pattern: item?.pattern ?? null,
    rain_ok: item?.rain_ok ?? true,
  });
  // Warmth and pattern are one choice each, and optional: tapping the chosen one again clears it.
  const pickOne = (key: 'warmth' | 'pattern', word: string) =>
    setFields({ ...fields, [key]: fields[key] === word ? null : word });
  const [photo, setPhoto] = useState<Photo | null>(null);
  const hadCutout = Boolean(item && (item.cutout_url || item.cutout_status === 'processing'));
  // keep: the photo as taken; ai: the AI cuts it out; hand: you brush it yourself, starting from the AI's cut-out
  const [mode, setMode] = useState<'keep' | 'ai' | 'hand'>(!item || hadCutout ? 'ai' : 'keep');
  const [editing, setEditing] = useState<Item | null>(null); // the item open in the brush editor
  const [waiting, setWaiting] = useState(false); // for the AI's cut-out before the editor opens
  const [redone, setRedone] = useState(false); // the AI was asked for a fresh cut-out, over any brush changes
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

  /** Wait until the photo and the AI's cut-out are made, then open the brush editor on the result. */
  async function brush(start: Promise<Item>) {
    setWaiting(true);
    try {
      let current = await start;
      for (let tries = 0; tries < 80; tries++) {
        if (current.photo_status !== 'processing' && current.cutout_status !== 'processing') break;
        await new Promise((done) => setTimeout(done, 1500));
        current = await getItem(current.id);
      }
      setEditing(current);
    } catch (e) {
      setError((e as Error).message);
    }
    setWaiting(false);
  }

  function pickMode(next: typeof mode) {
    setMode(next);
    // Editing an item: "by hand" opens the editor right away, on the AI's cut-out. With no cut-out yet, or one
    // from before outlines were saved (so the editor can't show what the AI removed), the AI makes it again first.
    if (item && next === 'hand') brush(hasOutline(item).then((yes) => (yes ? item : removeBackground(item.id))));
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const clean = { ...fields, name: fields.name.trim(), brand: fields.brand?.trim() || null };
      if (!item) {
        const added = addItem(clean, photo, mode !== 'keep');
        if (mode === 'hand' && photo) return brush(added); // the editor's Save or Cancel finishes
        return onDone(await added);
      }
      let saved = await updateItem(item.id, item.draft ? { ...clean, draft: false } : clean);
      if (mode === 'keep' && hadCutout) saved = await keepOriginalPhoto(item.id);
      if (mode === 'ai' && !hadCutout) saved = await removeBackground(item.id);
      onDone(saved);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  if (editing)
    return (
      <CutoutEditor
        item={editing}
        onCancel={() => (item ? (setEditing(null), setMode(editing.cutout_url ? 'ai' : 'keep')) : onDone(editing))}
        onDone={(edited) => (item ? setEditing(null) : onDone(edited))}
      />
    );

  // A draft needs everything (name and brand stay optional); a normal item just a section.
  const missing = [
    !fields.section_id && 'a section',
    ...(item?.draft
      ? [
          !fields.colors.length && 'a colour',
          !fields.seasons.length && 'a season',
          !fields.tags.length && 'what it’s good for',
        ]
      : []),
  ].filter(Boolean) as string[];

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
          <Kicker>
            {item?.draft
              ? `Fill in every detail to add it${left ? ` · ${left} more after this` : ''}`
              : item
                ? 'Change the details'
                : 'New in your closet'}
          </Kicker>
          <Display size={40}>{item?.draft ? 'Finish new item' : item ? 'Edit item' : 'Add an item'}</Display>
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
            <Kicker>Background</Kicker>
            <ChipRow wrap>
              <Chip label="Keep the photo" selected={mode === 'keep'} onPress={() => pickMode('keep')} />
              <Chip label="✂ Cut out by AI" selected={mode === 'ai'} onPress={() => pickMode('ai')} />
              <Chip label="🖌 Cut out by hand" selected={mode === 'hand'} onPress={() => pickMode('hand')} />
            </ChipRow>
            <Text style={[styles.cutoutNote, { color: c.muted }]}>
              {waiting
                ? 'Getting the AI’s cut-out ready for you to brush…'
                : mode === 'keep'
                  ? 'Saved as the photo you took.'
                  : mode === 'ai'
                    ? redone
                      ? 'The AI is cutting it out again. It shows in a few seconds.'
                      : hadCutout
                        ? 'Cut out by the AI. Not happy with it? Let the AI try again from the original photo.'
                        : 'The AI cuts it out a few seconds after you save. The original is kept too.'
                    : item
                      ? 'Your brush changes are saved. Pick it again to keep brushing.'
                      : 'After you add it, the AI makes a first cut-out and you brush to fix it.'}
            </Text>
            {item && hadCutout && mode === 'ai' && !redone && !waiting && (
              <Button
                kind="soft"
                title="✂ Cut out again by AI"
                onPress={() =>
                  removeBackground(item.id).then(
                    () => setRedone(true),
                    (e: Error) => setError(e.message),
                  )
                }
              />
            )}
          </View>
        )}

        {step(2, 'Name (optional)')}
        <Field
          label="Name"
          value={fields.name}
          onChangeText={(name) => setFields({ ...fields, name })}
          placeholder="Leave empty to call it e.g. “Navy top”"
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
        <Kicker>Warmth (optional)</Kicker>
        <ChipRow wrap>
          {(options.warmths ?? []).map((w) => (
            <Chip key={w} label={label(w)} selected={fields.warmth === w} onPress={() => pickOne('warmth', w)} />
          ))}
        </ChipRow>
        <Kicker>Pattern (optional, empty is plain)</Kicker>
        <ChipRow wrap>
          {(options.patterns ?? []).map((p) => (
            <Chip key={p} label={label(p)} selected={fields.pattern === p} onPress={() => pickOne('pattern', p)} />
          ))}
        </ChipRow>
        <Kicker>Rain</Kicker>
        <ChipRow wrap>
          <Chip
            label="☔ Not for rain"
            selected={fields.rain_ok === false}
            onPress={() => setFields({ ...fields, rain_ok: fields.rain_ok === false })}
          />
        </ChipRow>
      </ScrollView>

      <View style={[styles.bar, { backgroundColor: c.background }]}>
        {error && (
          <Text accessibilityRole="alert" style={{ color: c.danger }}>
            {error}
          </Text>
        )}
        {missing.length > 0 && item?.draft && (
          <Text style={{ color: c.muted }}>Still needed: {missing.join(', ')}</Text>
        )}
        <Button
          title={busy ? 'Saving…' : item && !item.draft ? 'Save changes' : 'Add to my closet'}
          onPress={save}
          disabled={busy || missing.length > 0}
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

/** Whether the AI's outline of this cut-out was saved (cut-outs made before Dec 20 have none). */
async function hasOutline(item: Item) {
  if (!item.cutout_url || !item.mask_url) return false;
  return fetch(photoSrc(item.mask_url)).then(
    (r) => r.ok,
    () => false,
  );
}
