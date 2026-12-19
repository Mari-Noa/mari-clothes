import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { photoSrc, type Item } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Kicker, Text } from '../../ui';

/** An outfit as a little mood board: the first piece big, the rest stacked beside it. */
export function OutfitCard({
  items,
  title,
  subtitle,
  actions,
}: {
  items: Item[];
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [first, ...rest] = items;
  const tile = (item: Item, i: number, style: object) => (
    <View key={item.id} style={[style, { backgroundColor: c.tiles[i % c.tiles.length] }]}>
      {item.thumb_url ? (
        <Image source={{ uri: photoSrc(item.thumb_url) }} style={styles.fill} accessibilityLabel={item.name} />
      ) : (
        <Kicker style={styles.noPhoto}>{item.name}</Kicker>
      )}
    </View>
  );

  return (
    <View
      style={[styles.card, { backgroundColor: c.surface, borderRadius: theme.radius }]}
      accessibilityLabel={`${title}: ${items.map((i) => i.name).join(', ')}`}
    >
      <View style={styles.board}>
        {first && tile(first, 0, styles.big)}
        {rest.length > 0 && (
          <View style={styles.stack}>{rest.slice(0, 3).map((item, i) => tile(item, i + 1, styles.small))}</View>
        )}
      </View>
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
  board: { flexDirection: 'row', gap: 4, padding: 4, aspectRatio: 4 / 3 },
  big: { flex: 2, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  stack: { flex: 1, gap: 4 },
  small: { flex: 1, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, resizeMode: 'cover' },
  noPhoto: { textAlign: 'center', padding: 6 },
  text: { paddingHorizontal: 14, paddingTop: 10, gap: 3 },
  title: { fontSize: 15, fontWeight: '600' },
  names: { fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8, padding: 12, flexWrap: 'wrap' },
});
