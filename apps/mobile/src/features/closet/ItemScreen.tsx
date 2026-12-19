import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { deleteItem, photoSrc, type Item, type Section } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Display, FadeIn, Kicker, Tag, Text, label } from '../../ui';

type Props = { item: Item; sections: Section[]; onEdit: () => void; onDeleted: () => void; onBack: () => void };

/** One item: the big photo and everything about it. */
export function ItemScreen({ item, sections, onEdit, onDeleted, onBack }: Props) {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const [confirming, setConfirming] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const c = theme.colors;
  const wide = width > 760;
  const section = sections.find((s) => s.id === item.section_id)?.name;

  const group = (title: string, words: string[]) =>
    words.length > 0 && (
      <View style={styles.group}>
        <Kicker>{title}</Kicker>
        <View style={styles.tags}>
          {words.map((w) => (
            <Tag key={w}>{label(w)}</Tag>
          ))}
        </View>
      </View>
    );

  return (
    <ScrollView contentContainerStyle={styles.screen} showsVerticalScrollIndicator={false}>
      <View style={styles.back}>
        <Button quiet title="← Back" onPress={onBack} />
      </View>
      <View style={[styles.layout, wide && styles.wide]}>
        <FadeIn style={wide ? styles.half : undefined}>
          <Pressable
            accessibilityRole="imagebutton"
            accessibilityLabel={zoomed ? 'Show the whole photo' : 'Zoom in on the photo'}
            onPress={() => setZoomed(!zoomed)}
            style={[styles.photoBox, { backgroundColor: c.tiles[0], borderRadius: theme.radius }]}
          >
            {item.photo_url ? (
              <Image
                source={{ uri: photoSrc(item.photo_url) }}
                style={[styles.photo, { resizeMode: zoomed ? 'cover' : 'contain' }]}
                accessibilityLabel={item.name}
              />
            ) : (
              <Kicker>{item.photo_status === 'processing' ? 'Getting the photo ready…' : 'No photo'}</Kicker>
            )}
          </Pressable>
        </FadeIn>

        <FadeIn index={2} style={[styles.details, wide && styles.half]}>
          <Kicker>{[section, item.brand].filter(Boolean).join(' · ')}</Kicker>
          <Display size={wide ? 40 : 32}>{item.name}</Display>
          {item.photo_status === 'failed' && (
            <Text style={{ color: c.danger }}>This photo couldn't be read. Try another one.</Text>
          )}
          {group('Colours', item.colors)}
          {group('Seasons', item.seasons)}
          {group('Good for', item.tags)}
          <View style={styles.actions}>
            <Button title="Edit" onPress={onEdit} />
            {confirming ? (
              <View style={[styles.confirm, { backgroundColor: c.soft, borderRadius: theme.radius }]}>
                <Text>Delete this item for good?</Text>
                <Button kind="danger" title="Yes, delete" onPress={() => deleteItem(item.id).then(onDeleted)} />
                <Button quiet title="Keep it" onPress={() => setConfirming(false)} />
              </View>
            ) : (
              <Button quiet title="Delete" onPress={() => setConfirming(true)} />
            )}
          </View>
        </FadeIn>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 12, paddingBottom: 32 },
  back: { alignSelf: 'flex-start', marginLeft: -8 },
  layout: { gap: 24 },
  wide: { flexDirection: 'row', alignItems: 'flex-start' },
  half: { flex: 1 },
  photoBox: { aspectRatio: 4 / 5, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  details: { gap: 16 },
  group: { gap: 8 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { gap: 10, marginTop: 8 },
  confirm: { gap: 8, padding: 16 },
});
