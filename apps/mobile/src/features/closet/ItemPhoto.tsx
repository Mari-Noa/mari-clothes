import { Image, StyleSheet } from 'react-native';

import { photoSrc, type Item } from '../../api/client';

/** Fills its box with the item's picture. A cut-out floats on the tile colour; a plain photo fills the box. */
export function ItemPhoto({ item, original }: { item: Item; original?: boolean }) {
  const cutout = !original && item.cutout_url;
  const uri = cutout || (original ? item.photo_url : item.thumb_url);
  if (!uri) return null;
  return (
    <Image
      source={{ uri: photoSrc(uri) }}
      style={cutout ? styles.floating : styles.fill}
      accessibilityLabel={item.name}
    />
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, resizeMode: 'cover' },
  floating: { position: 'absolute', top: '8%', left: '8%', right: '8%', bottom: '8%', resizeMode: 'contain' },
});
