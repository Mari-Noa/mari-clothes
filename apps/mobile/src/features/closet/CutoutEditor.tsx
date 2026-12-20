import { useEffect, useRef, useState } from 'react';
import { Image, PanResponder, ScrollView, StyleSheet, View } from 'react-native';

import { editCutout, photoSrc, type Item, type Stroke } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ChipRow, Display, Kicker, Text, useToast } from '../../ui';

const BRUSHES = { Small: 0.015, Medium: 0.035, Large: 0.07 }; // radius, as a share of the photo's width
const MAX_STROKES = 5000; // what the server accepts in one save

/**
 * Fix a cut-out by hand: brush over the photo to wipe the background away, or bring parts of the photo back.
 * The areas the cut-out drops show darker. The strokes go to the server, which paints them on the real mask.
 */
export function CutoutEditor({
  item,
  onDone,
  onCancel,
}: {
  item: Item;
  onDone: (item: Item) => void;
  onCancel: () => void;
}) {
  const { theme } = useTheme();
  const toast = useToast();
  const c = theme.colors;
  const [ratio, setRatio] = useState(1); // photo width / height
  const [width, setWidth] = useState(0);
  const [erase, setErase] = useState(true);
  const [brush, setBrush] = useState<keyof typeof BRUSHES>('Medium');
  const [groups, setGroups] = useState<Stroke[][]>([]); // one group per finger stroke, so Undo takes back a whole line
  const [maskShown, setMaskShown] = useState(Boolean(item.mask_url));
  const [saving, setSaving] = useState(false);
  const [painting, setPainting] = useState(false); // the page holds still while a finger paints
  const photo = photoSrc(item.photo_url!);

  useEffect(() => {
    Image.getSize(
      photo,
      (w, h) => setRatio(w / h),
      () => {},
    );
  }, [photo]);

  const latest = useRef({ width, ratio, erase, r: BRUSHES[brush] });
  latest.current = { width, ratio, erase, r: BRUSHES[brush] };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false, // the page must not scroll away mid-stroke
      onPanResponderGrant: (e) => {
        setPainting(true);
        setGroups((g) => [...g, []]);
        dab(e.nativeEvent.locationX, e.nativeEvent.locationY);
      },
      onPanResponderMove: (e) => dab(e.nativeEvent.locationX, e.nativeEvent.locationY),
      onPanResponderRelease: () => setPainting(false),
      onPanResponderTerminate: () => setPainting(false),
    }),
  ).current;

  function dab(px: number, py: number) {
    const { width: w, ratio: q, erase: wipe, r } = latest.current;
    if (!w) return;
    const x = Math.min(Math.max(px / w, 0), 1);
    const y = Math.min(Math.max(py / (w / q), 0), 1);
    setGroups((g) => {
      const line = g[g.length - 1] ?? [];
      const last = line[line.length - 1];
      // Skip dabs that mostly overlap the last one: same look, far fewer to send.
      if (last && Math.hypot(last.x - x, (last.y - y) / q) < r / 2) return g;
      if (g.reduce((n, l) => n + l.length, 0) >= MAX_STROKES) return g;
      return [...g.slice(0, -1), [...line, { x, y, r, erase: wipe }]];
    });
  }

  async function save() {
    setSaving(true);
    try {
      onDone(await editCutout(item.id, groups.flat()));
      toast('Saving your cut-out…');
    } catch (e) {
      toast((e as Error).message);
      setSaving(false);
    }
  }

  const strokes = groups.flat();
  const height = width / ratio;
  return (
    <ScrollView contentContainerStyle={styles.screen} scrollEnabled={!painting}>
      <Button quiet title="← Cancel" onPress={onCancel} />
      <Display size={30}>Fix the cut-out</Display>
      <Text style={{ color: c.muted }}>Brush over the photo. The darker parts are left out of the cut-out.</Text>

      <ChipRow>
        <Chip label="🧽 Erase background" selected={erase} onPress={() => setErase(true)} />
        <Chip label="🖌 Bring back" selected={!erase} onPress={() => setErase(false)} />
      </ChipRow>
      <ChipRow>
        {(Object.keys(BRUSHES) as (keyof typeof BRUSHES)[]).map((b) => (
          <Chip key={b} label={b} selected={brush === b} onPress={() => setBrush(b)} />
        ))}
      </ChipRow>

      <View style={styles.frame} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <View
            {...pan.panHandlers}
            style={[styles.canvas, { width, height, borderRadius: Math.min(theme.radius, 16) }]}
            accessibilityLabel="Photo to brush on"
          >
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} pointerEvents="none" />
            {maskShown && item.mask_url && (
              <Image
                source={{ uri: photoSrc(item.mask_url) }}
                style={[StyleSheet.absoluteFill, styles.mask]}
                pointerEvents="none"
                onError={() => setMaskShown(false)} // older cut-outs have no mask: just the photo then
              />
            )}
            {strokes.map((s, i) => {
              const size = s.r * 2 * width;
              return (
                <View
                  key={i}
                  pointerEvents="none"
                  style={[
                    styles.dab,
                    {
                      left: s.x * width - size / 2,
                      top: s.y * height - size / 2,
                      width: size,
                      height: size,
                      backgroundColor: s.erase ? 'rgba(20, 10, 10, 0.6)' : 'rgba(255, 255, 255, 0.55)',
                    },
                  ]}
                />
              );
            })}
          </View>
        )}
      </View>

      <Kicker>{strokes.length === 0 ? 'Nothing painted yet' : `${groups.length} brush strokes`}</Kicker>
      <View style={styles.actions}>
        <Button kind="soft" title="↶ Undo" onPress={() => setGroups(groups.slice(0, -1))} disabled={!groups.length} />
        <Button title={saving ? 'Saving…' : 'Save cut-out'} onPress={save} disabled={!strokes.length || saving} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 12, paddingBottom: 40 },
  frame: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  canvas: { overflow: 'hidden' },
  // Multiply: the mask's white leaves the photo as it is, its black darkens what the cut-out drops.
  mask: { opacity: 0.6, mixBlendMode: 'multiply' },
  dab: { position: 'absolute', borderRadius: 999 },
  actions: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
});
