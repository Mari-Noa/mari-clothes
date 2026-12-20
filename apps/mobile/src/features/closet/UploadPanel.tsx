import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { photoSrc, type Item } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Kicker, Text } from '../../ui';

/** One photo of a "many photos" upload: the local picture, then the item the server made from it. */
export type Upload = { uri: string; state: 'waiting' | 'uploading' | 'sent' | 'failed'; item?: Item };

/** What a photo is up to, in words, from the upload and then the item's photo and cut-out status. */
export function stepOf(upload: Upload, live?: Item): { text: string; done: boolean } {
  const item = live ?? upload.item;
  if (upload.state === 'waiting') return { text: 'Waiting to upload', done: false };
  if (upload.state === 'uploading') return { text: 'Uploading…', done: false };
  if (upload.state === 'failed' || !item || item.photo_status === 'failed') return { text: 'Failed', done: true };
  if (item.photo_status === 'processing') return { text: 'Preparing the photo…', done: false };
  if (item.cutout_status === 'processing') return { text: 'Removing the background…', done: false };
  if (item.cutout_status === 'failed') return { text: 'Done, kept the original', done: true };
  return { text: 'Done ✓', done: true };
}

/** A small card on the side that follows each photo of a batch until it's ready. */
export function UploadPanel({
  uploads,
  items,
  onClose,
  onFinish,
}: {
  uploads: Upload[];
  items: Item[];
  onClose: () => void;
  onFinish: () => void; // open the details form for the new photos
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const steps = uploads.map((u) =>
    stepOf(
      u,
      items.find((i) => i.id === u.item?.id),
    ),
  );
  const finished = steps.filter((s) => s.done).length;
  const all = finished === uploads.length;

  return (
    <View
      style={[styles.panel, { backgroundColor: c.surface, borderRadius: Math.min(theme.radius, 18) }]}
      accessibilityLabel={`Photos: ${finished} of ${uploads.length} ready`}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.head}>
        <Kicker>
          {all ? 'Photos ready · now add their details' : `Adding photos · ${finished} of ${uploads.length}`}
        </Kicker>
        {all && (
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10}>
            <Text style={{ color: c.muted }}>✕</Text>
          </Pressable>
        )}
      </View>
      <View style={[styles.bar, { backgroundColor: c.soft }]}>
        <View style={[styles.fill, { backgroundColor: c.accent, width: `${(finished / uploads.length) * 100}%` }]} />
      </View>
      <ScrollView style={styles.list}>
        {uploads.map((u, i) => {
          const live = items.find((x) => x.id === u.item?.id);
          const thumb = live?.cutout_url ?? live?.thumb_url;
          return (
            <View key={u.uri + i} style={styles.row}>
              <Image
                source={{ uri: thumb ? photoSrc(thumb) : u.uri }}
                style={[styles.thumb, { backgroundColor: c.soft }]}
              />
              <Text numberOfLines={1} style={[styles.step, { color: steps[i].done ? c.text : c.muted }]}>
                {steps[i].text}
              </Text>
            </View>
          );
        })}
      </ScrollView>
      {all && uploads.some((u) => u.state === 'sent') && <Button title="Fill in their details →" onPress={onFinish} />}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    right: 4,
    bottom: 76,
    width: 250,
    padding: 12,
    gap: 8,
    boxShadow: '0px 8px 24px rgba(40, 30, 30, 0.16)',
  },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bar: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4 },
  list: { maxHeight: 220 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  thumb: { width: 36, height: 36, borderRadius: 8, resizeMode: 'cover' },
  step: { flex: 1, fontSize: 13 },
});
