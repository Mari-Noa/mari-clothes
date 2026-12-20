import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { type Item, type Layout, type Slot } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Kicker, Text } from '../../ui';
import { ItemPhoto } from '../closet/ItemPhoto';

// Where each piece goes, like a flat-lay mood board: extras down the left, the main pieces down the right.
// The number is how much of its column's height the piece gets.
const LEFT: Partial<Record<Slot, number>> = { coat: 3, bag: 2.4, shoes: 1.6, jewelry: 1 };
const RIGHT: Partial<Record<Slot, number>> = { top: 2, dress: 5, bottom: 3 };
const ORDER: Slot[] = ['coat', 'top', 'dress', 'bag', 'bottom', 'jewelry', 'shoes'];

/** An outfit as a collage: cut-outs floating on a plain background, each piece in its usual spot. */
export const BOARD_RATIO = 4 / 5; // width / height, shared with the outfit builder

export function OutfitCard({
  items,
  title,
  subtitle,
  actions,
  layout,
}: {
  items: Item[];
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  layout?: Layout | null; // a hand-built outfit: every piece where its owner put it
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const sorted = [...items].sort((a, b) => ORDER.indexOf(a.slot ?? 'jewelry') - ORDER.indexOf(b.slot ?? 'jewelry'));
  const left: Item[] = [];
  const right: Item[] = [];
  for (const item of sorted) {
    if (item.slot && item.slot in LEFT) left.push(item);
    else if (item.slot && item.slot in RIGHT) right.push(item);
    else (left.length <= right.length ? left : right).push(item); // a piece with no known spot fills the gap
  }
  const piece = (item: Item, i: number) => {
    const weight = LEFT[item.slot as Slot] ?? RIGHT[item.slot as Slot] ?? 2;
    return (
      <View key={item.id} style={[styles.piece, { flex: weight }]}>
        {item.cutout_url ? (
          <ItemPhoto item={item} />
        ) : (
          <View style={[styles.tile, { backgroundColor: c.tiles[i % c.tiles.length] }]}>
            {item.thumb_url ? <ItemPhoto item={item} /> : <Kicker style={styles.noPhoto}>{item.name}</Kicker>}
          </View>
        )}
      </View>
    );
  };

  return (
    <View
      style={[styles.card, { backgroundColor: c.surface, borderRadius: theme.radius }]}
      accessibilityLabel={`${title}: ${items.map((i) => i.name).join(', ')}`}
    >
      {layout && items.every((i) => layout[i.id]) ? (
        <View style={styles.free}>
          {items.map((item) => {
            const [x, y, size] = layout[item.id];
            const box = { left: `${x * 100}%`, top: `${y * 100}%`, width: `${size * 100}%` } as const;
            return (
              <View key={item.id} style={[styles.spot, box]}>
                <ItemPhoto item={item} />
              </View>
            );
          })}
        </View>
      ) : (
        <View style={styles.board}>
          {left.length > 0 && <View style={styles.column}>{left.map(piece)}</View>}
          {right.length > 0 && <View style={[styles.column, styles.main]}>{right.map((x, i) => piece(x, i + 3))}</View>}
        </View>
      )}
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {subtitle && <Kicker>{subtitle}</Kicker>}
        <Text numberOfLines={2} style={[styles.names, { color: c.muted }]}>
          {items.map((i) => i.name).join(' · ')}
        </Text>
      </View>
      {actions && <View style={styles.actions}>{actions}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', boxShadow: '0px 4px 16px rgba(40, 30, 30, 0.07)' },
  board: { flexDirection: 'row', gap: 6, padding: 10, aspectRatio: BOARD_RATIO },
  free: { aspectRatio: BOARD_RATIO, overflow: 'hidden' },
  spot: { position: 'absolute', aspectRatio: 1 },
  column: { flex: 1, gap: 6 },
  main: { flex: 1.15 },
  piece: { minHeight: 0 },
  tile: { flex: 1, margin: '6%', borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  noPhoto: { textAlign: 'center', padding: 6 },
  text: { paddingHorizontal: 14, paddingTop: 10, gap: 3 },
  title: { fontSize: 15, fontWeight: '600' },
  names: { fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8, padding: 12, flexWrap: 'wrap' },
});
