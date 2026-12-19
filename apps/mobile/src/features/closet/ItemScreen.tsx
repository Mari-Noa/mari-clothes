import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';

import { deleteItem, photoSrc, type Item, type Section } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, label } from '../../ui';

type Props = { item: Item; sections: Section[]; onEdit: () => void; onDeleted: () => void; onBack: () => void };

export function ItemScreen({ item, sections, onEdit, onDeleted, onBack }: Props) {
  const { theme } = useTheme();
  const [confirming, setConfirming] = useState(false);
  const line = (title: string, words: string[]) =>
    words.length > 0 && (
      <Text style={{ color: theme.colors.text }}>
        <Text style={{ color: theme.colors.muted }}>{title}: </Text>
        {words.map(label).join(', ')}
      </Text>
    );

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <View style={styles.back}>
        <Button quiet title="‹ Back" onPress={onBack} />
      </View>
      {item.photo_url && (
        <Image
          source={{ uri: photoSrc(item.photo_url) }}
          style={[styles.photo, { borderRadius: theme.radius }]}
          accessibilityLabel={item.name}
        />
      )}
      {item.photo_status === 'failed' && (
        <Text style={{ color: theme.colors.danger }}>This photo couldn't be read. Try another one.</Text>
      )}
      <Text style={[styles.title, { color: theme.colors.text }]}>{item.name}</Text>
      {line('Section', [sections.find((s) => s.id === item.section_id)?.name ?? ''])}
      {item.brand && line('Brand', [item.brand])}
      {line('Colours', item.colors)}
      {line('Seasons', item.seasons)}
      {line('Good for', item.tags)}
      <Button title="Edit" onPress={onEdit} />
      {confirming ? (
        <Button quiet title="Tap again to delete for good" onPress={() => deleteItem(item.id).then(onDeleted)} />
      ) : (
        <Button quiet title="Delete" onPress={() => setConfirming(true)} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 12, paddingBottom: 32 },
  photo: { width: '100%', aspectRatio: 1, resizeMode: 'contain' },
  title: { fontSize: 24, fontWeight: '600' },
  back: { alignSelf: 'flex-start' },
});
