import { useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { type Item, type Layout, type Slot } from '../../api/client';
import { ThemeOverride, useTheme } from '../../theme/ThemeProvider';
import type { ThemeName } from '../../theme/themes';
import { Kicker, Text } from '../../ui';
import { ItemPhoto } from '../closet/ItemPhoto';

// Where each piece goes on a flat-lay mood board: left, top, width, height (parts of the board) and a slight
// turn in degrees. The boxes overlap on purpose, like clothes laid out on the floor.
type Box = [number, number, number, number, number];
const SPOTS: Partial<Record<Slot, Box>> = {
  coat: [0.0, 0.03, 0.5, 0.42, -6],
  top: [0.28, 0.02, 0.44, 0.32, 0],
  dress: [0.24, 0.02, 0.52, 0.66, 0],
  bottom: [0.27, 0.29, 0.46, 0.68, 0],
  bag: [0.63, 0.4, 0.36, 0.28, 7],
  shoes: [0.64, 0.71, 0.34, 0.26, -8],
  jewelry: [0.7, 0.05, 0.26, 0.22, 0],
};
const SPARE: Box[] = [
  [0.02, 0.5, 0.3, 0.24, -4],
  [0.02, 0.74, 0.3, 0.24, 5],
  [0.7, 0.24, 0.26, 0.2, 4],
];
// Drawn back to front: the coat lies under everything, small things sit on top.
const ORDER: Slot[] = ['coat', 'bag', 'bottom', 'dress', 'top', 'shoes', 'jewelry'];

/** An outfit as a collage: cut-outs floating on a plain background, each piece in its usual spot. */
export const BOARD_RATIO = 4 / 5; // width / height, shared with the outfit builder

// An outfit's style picks the look of its card: gym clothes get the pilates theme, a date the wine-red one.
const VIBES: Record<string, { theme: ThemeName; label: string }> = {
  sport: { theme: 'hotcore', label: 'Sporty' },
  date: { theme: 'rouge', label: 'Date night' },
  party: { theme: 'chrome', label: 'Party' },
  formal: { theme: 'mono', label: 'Dressed up' },
  work: { theme: 'mono', label: 'Work' },
};
const SUMMER = { theme: 'aloha' as ThemeName, label: 'Summer' };

/** The vibe most of the pieces share, or none for everyday outfits (they keep your own theme). */
export function vibeOf(items: Item[]) {
  const votes: Record<string, number> = {};
  for (const item of items) for (const tag of item.tags) if (VIBES[tag]) votes[tag] = (votes[tag] ?? 0) + 1;
  const top = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
  if (top && top[1] * 2 >= items.length) return VIBES[top[0]];
  const summery =
    items.length > 0 &&
    items.every((i) => i.seasons.length > 0 && i.seasons.every((s) => s === 'summer' || s === 'spring'));
  return summery ? SUMMER : null;
}

export function OutfitCard(props: Parameters<typeof Card>[0]) {
  const { vibeCards } = useTheme();
  const vibe = vibeCards ? vibeOf(props.items) : null;
  const [big, setBig] = useState(false);
  const dress = (card: ReactNode) => (vibe ? <ThemeOverride name={vibe.theme}>{card}</ThemeOverride> : card);
  return (
    <>
      {dress(<Card {...props} vibe={vibe?.label} onOpen={() => setBig(true)} />)}
      {/* Tap the pictures to see the outfit big; tap anywhere to close. */}
      <Modal visible={big} transparent animationType="fade" onRequestClose={() => setBig(false)}>
        <Pressable style={styles.shade} onPress={() => setBig(false)} accessibilityLabel="Close">
          <View style={styles.big}>{dress(<Card {...props} actions={undefined} vibe={vibe?.label} />)}</View>
        </Pressable>
      </Modal>
    </>
  );
}

function Card({
  items,
  title,
  subtitle,
  actions,
  layout,
  vibe,
  onOpen,
}: {
  items: Item[];
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  layout?: Layout | null; // a hand-built outfit: every piece where its owner put it
  vibe?: string;
  onOpen?: () => void;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const sorted = [...items].sort((a, b) => ORDER.indexOf(a.slot ?? 'jewelry') - ORDER.indexOf(b.slot ?? 'jewelry'));
  const used: Partial<Record<Slot, number>> = {};
  let spare = 0;
  const boxes = sorted.map((item): Box => {
    const home = item.slot && SPOTS[item.slot];
    if (!home) return SPARE[spare++ % SPARE.length];
    const n = (used[item.slot!] = (used[item.slot!] ?? -1) + 1); // a second top etc. lies a little lower and right
    return [home[0] + n * 0.07, home[1] + n * 0.06, home[2], home[3], home[4] + n * 6];
  });
  const picture = (item: Item, i: number) =>
    item.cutout_url ? (
      <ItemPhoto item={item} />
    ) : (
      <View style={[styles.tile, { backgroundColor: c.tiles[i % c.tiles.length] }]}>
        {item.thumb_url ? <ItemPhoto item={item} /> : <Kicker style={styles.noPhoto}>{item.name}</Kicker>}
      </View>
    );

  return (
    <View
      style={[styles.card, { backgroundColor: c.surface, borderRadius: theme.radius }, theme.card]}
      accessibilityLabel={`${title}: ${items.map((i) => i.name).join(', ')}`}
    >
      <Pressable
        onPress={onOpen}
        disabled={!onOpen}
        accessibilityRole="button"
        accessibilityLabel="See the outfit bigger"
      >
        {layout && items.every((i) => layout[i.id]) ? (
          <View style={styles.free}>
            {items.map((item) => {
              const [x, y, size, turn = 0] = layout[item.id];
              const box = { left: `${x * 100}%`, top: `${y * 100}%`, width: `${size * 100}%` } as const;
              return (
                <View key={item.id} style={[styles.spot, box, { transform: [{ rotate: `${turn}deg` }] }]}>
                  <ItemPhoto item={item} />
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.free}>
            {sorted.map((item, i) => {
              const [x, y, w, h, turn] = boxes[i];
              const box = {
                left: `${x * 100}%`,
                top: `${y * 100}%`,
                width: `${w * 100}%`,
                height: `${h * 100}%`,
              } as const;
              return (
                <View key={item.id} style={[styles.laid, box, { transform: [{ rotate: `${turn}deg` }] }]}>
                  {picture(item, i)}
                </View>
              );
            })}
          </View>
        )}
      </Pressable>
      {vibe && (
        <View style={[styles.vibe, { backgroundColor: c.accent, borderRadius: theme.buttonRadius ?? 999 }]}>
          <Text style={[styles.vibeText, { color: c.onAccent }, theme.upperLabels && styles.upper]}>{vibe}</Text>
        </View>
      )}
      <View style={styles.text}>
        <Text style={[styles.title, vibe ? { fontFamily: theme.fonts.display, fontSize: 14 } : null]}>{title}</Text>
        {subtitle && <Kicker style={[styles.plain, styles.small]}>{subtitle}</Kicker>}
        <Text numberOfLines={1} style={[styles.names, { color: c.muted }]}>
          {items.map((i) => i.name).join(' · ')}
        </Text>
      </View>
      {actions && <View style={styles.actions}>{actions}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  shade: {
    flex: 1,
    backgroundColor: 'rgba(20, 12, 12, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  big: { width: '100%', maxWidth: 440 },
  card: { overflow: 'hidden', boxShadow: '0px 4px 16px rgba(40, 30, 30, 0.07)' },
  free: { aspectRatio: BOARD_RATIO, overflow: 'hidden' },
  spot: { position: 'absolute', aspectRatio: 1 },
  laid: { position: 'absolute' },
  tile: {
    flex: 1,
    margin: '6%',
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 3px 10px rgba(40, 30, 30, 0.18)', // plain photos overlap too, so lift each one a little
  },
  noPhoto: { textAlign: 'center', padding: 6 },
  vibe: { position: 'absolute', top: 8, left: 8, paddingHorizontal: 8, paddingVertical: 2 },
  vibeText: { fontSize: 9, fontWeight: '700' },
  upper: { textTransform: 'uppercase', letterSpacing: 1 },
  plain: { textTransform: 'none', letterSpacing: 0 }, // long reasons stay easy to read in CAPITALS themes
  // Small text, so the outfit itself gets the room.
  text: { paddingHorizontal: 10, paddingVertical: 6, gap: 1 },
  small: { fontSize: 11 },
  title: { fontSize: 12, fontWeight: '600' },
  names: { fontSize: 10 },
  actions: { flexDirection: 'row', gap: 8, padding: 12, flexWrap: 'wrap' },
});
