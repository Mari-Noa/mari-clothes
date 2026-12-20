import { useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { getItems, getSections, saveOutfit, type Item, type Layout, type Section, type Spot } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Display, Field, Kicker, Text, useToast } from '../../ui';
import { ItemPhoto } from '../closet/ItemPhoto';
import { BOARD_RATIO } from './OutfitCard';

// Where a new piece lands, by its section, so the board starts out overlapping like the outfit collage.
// shortcut: the same section → slot names as the server's suggest.SLOTS; send a slot with each item if they drift.
const START: Record<string, Spot> = {
  'Coats and jackets': [0.0, 0.03, 0.48, -6],
  Tops: [0.28, 0.02, 0.42],
  Dresses: [0.24, 0.02, 0.52],
  Bags: [0.62, 0.42, 0.36, 7],
  Bottoms: [0.27, 0.3, 0.46],
  Shoes: [0.64, 0.72, 0.32, -8],
  Jewelry: [0.7, 0.05, 0.24],
  Accessories: [0.7, 0.05, 0.24],
};
const MIN_SIZE = 0.15;
const MAX_SIZE = 0.9;
const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);

/** Make an outfit by hand: tap pieces to put them on the board, drag them around, resize, then save. */
export function OutfitBuilder({ onSaved, onCancel }: { onSaved: () => void; onCancel: () => void }) {
  const { theme } = useTheme();
  const toast = useToast();
  const c = theme.colors;
  const [items, setItems] = useState<Item[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [layout, setLayout] = useState<Layout>({}); // by item id; key order is drawing order, last on top
  const [selected, setSelected] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [width, setWidth] = useState(0); // the board's size in pixels, to turn finger moves into 0-1 shares
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    getItems().then(
      (all) => setItems(all.filter((i) => i.thumb_url)),
      () => {},
    );
    getSections().then(setSections, () => {});
  }, []);

  const placed = Object.keys(layout).map(Number);
  const toggle = (item: Item) => {
    const { [item.id]: gone, ...rest } = layout;
    if (gone) return (setLayout(rest), setSelected(null));
    const section = sections.find((s) => s.id === item.section_id)?.name ?? '';
    setLayout({ ...layout, [item.id]: START[section] ?? [0.3, 0.3, 0.4] });
    setSelected(item.id);
  };
  const move = (id: number, spot: Spot) => setLayout((l) => ({ ...l, [id]: spot }));
  const resize = (by: number) => {
    if (selected === null) return;
    const [x, y, size, turn] = layout[selected];
    const next = clamp(size + by, MIN_SIZE, MAX_SIZE);
    move(selected, [clamp(x, 0, 1 - next), clamp(y, 0, 1 - next * BOARD_RATIO), next, turn]);
  };
  const rotate = (by: number) => {
    if (selected === null) return;
    const [x, y, size, turn = 0] = layout[selected];
    move(selected, [x, y, size, ((turn + by + 540) % 360) - 180]); // kept between -180 and 180 degrees
  };
  const toFront = () => {
    if (selected === null) return;
    const { [selected]: spot, ...rest } = layout;
    setLayout({ ...rest, [selected]: spot });
  };

  async function save() {
    try {
      const pieces = placed.map((id) => items.find((i) => i.id === id)!);
      await saveOutfit(pieces, name.trim() || 'My outfit', layout);
      toast('Saved to your outfits');
      onSaved();
    } catch (e) {
      toast((e as Error).message);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.screen} scrollEnabled={!dragging} showsVerticalScrollIndicator={false}>
      <Button quiet title="← Outfits" onPress={onCancel} />
      <Display size={32}>Build an outfit</Display>
      <Text style={{ color: c.muted }}>
        Tap pieces below to add them, then drag them where you like. Pieces can overlap and turn.
      </Text>

      <View
        style={[styles.board, { backgroundColor: c.surface, borderRadius: theme.radius }]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      >
        {placed.length === 0 && <Kicker style={styles.hint}>Your outfit goes here</Kicker>}
        {width > 0 &&
          placed.map((id) => {
            const item = items.find((i) => i.id === id);
            return item ? (
              <Piece
                key={id}
                item={item}
                spot={layout[id]}
                width={width}
                selected={selected === id}
                ring={c.accent}
                onPick={() => setSelected(id)}
                onMove={(spot) => move(id, spot)}
                onDragging={setDragging}
              />
            ) : null;
          })}
      </View>

      {selected !== null && layout[selected] && (
        <View style={styles.tools}>
          <Button kind="soft" title="− Smaller" onPress={() => resize(-0.06)} />
          <Button kind="soft" title="+ Bigger" onPress={() => resize(0.06)} />
          <Button kind="soft" title="↺ Turn" onPress={() => rotate(-15)} />
          <Button kind="soft" title="↻ Turn" onPress={() => rotate(15)} />
          <Button kind="soft" title="To front" onPress={toFront} />
          <Button kind="quiet" title="Remove" onPress={() => toggle(items.find((i) => i.id === selected)!)} />
        </View>
      )}

      <Kicker>Your closet</Kicker>
      {items.length === 0 && <Text style={{ color: c.muted }}>Add items with photos in the Closet tab first.</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
        {items.map((item, i) => (
          <Pressable
            key={item.id}
            onPress={() => toggle(item)}
            accessibilityRole="button"
            accessibilityLabel={`${layout[item.id] ? 'Take off' : 'Add'} ${item.name}`}
            style={[
              styles.thumb,
              {
                backgroundColor: c.tiles[i % c.tiles.length],
                borderColor: layout[item.id] ? c.accent : 'transparent',
                borderRadius: Math.min(theme.radius, 16),
              },
            ]}
          >
            <ItemPhoto item={item} />
          </Pressable>
        ))}
      </ScrollView>

      <Field label="Name" value={name} onChangeText={setName} placeholder="Friday dinner" />
      <Button title="♡ Save outfit" onPress={save} disabled={placed.length === 0} />
    </ScrollView>
  );
}

/** One piece on the board. Dragging it moves it; the numbers are shares of the board so any screen size works. */
function Piece({
  item,
  spot,
  width,
  selected,
  ring,
  onPick,
  onMove,
  onDragging,
}: {
  item: Item;
  spot: Spot;
  width: number;
  selected: boolean;
  ring: string;
  onPick: () => void;
  onMove: (spot: Spot) => void;
  onDragging: (on: boolean) => void;
}) {
  const latest = useRef({ spot, width, onMove, onPick, onDragging });
  latest.current = { spot, width, onMove, onPick, onDragging };
  const start = useRef(spot);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false, // keep the finger even if the page wants to scroll
      onPanResponderGrant: () => {
        start.current = latest.current.spot;
        latest.current.onPick();
        latest.current.onDragging(true);
      },
      onPanResponderMove: (_, g) => {
        const { width: w } = latest.current;
        const [x, y, size, turn] = start.current;
        const height = w / BOARD_RATIO;
        latest.current.onMove([
          clamp(x + g.dx / w, 0, 1 - size),
          clamp(y + g.dy / height, 0, 1 - (size * w) / height),
          size,
          turn,
        ]);
      },
      onPanResponderRelease: () => latest.current.onDragging(false),
      onPanResponderTerminate: () => latest.current.onDragging(false),
    }),
  ).current;

  const [x, y, size, turn = 0] = spot;
  const height = width / BOARD_RATIO;
  return (
    <View
      {...pan.panHandlers}
      accessibilityLabel={item.name}
      style={[
        styles.piece,
        {
          left: x * width,
          top: y * height,
          width: size * width,
          height: size * width,
          transform: [{ rotate: `${turn}deg` }],
        },
        selected && { borderColor: ring },
      ]}
    >
      <ItemPhoto item={item} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 14, paddingBottom: 40 },
  board: {
    aspectRatio: BOARD_RATIO,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    overflow: 'hidden',
    boxShadow: '0px 4px 16px rgba(40, 30, 30, 0.07)',
  },
  hint: { position: 'absolute', top: '48%', width: '100%', textAlign: 'center' },
  piece: { position: 'absolute', borderWidth: 2, borderColor: 'transparent', borderRadius: 12 },
  tools: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  shelf: { gap: 10, paddingVertical: 4 },
  thumb: { width: 84, height: 84, borderWidth: 2, overflow: 'hidden' },
});
