import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CHANGELOG, type Release } from '../../changelog';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Kicker, Tag, Text } from '../../ui';

/** The home page card: what the newest version added, and every earlier one on request. */
export function WhatsNew() {
  const { theme } = useTheme();
  const c = theme.colors;
  const [all, setAll] = useState(false);
  const [latest, ...earlier] = CHANGELOG;

  const release = (r: Release, first = false) => (
    <View key={r.version} style={styles.release}>
      <View style={styles.head}>
        <Tag solid={first}>v{r.version}</Tag>
        {r.date && (
          <Kicker>
            {new Date(`${r.date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
          </Kicker>
        )}
      </View>
      {r.changes.map((change) => (
        <Text key={change} style={[styles.change, !first && { color: c.muted }]}>
          • {change}
        </Text>
      ))}
    </View>
  );

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderRadius: theme.radius }]}>
      <Kicker>What’s new</Kicker>
      {release(latest, true)}
      {all && earlier.map((r) => release(r))}
      <View style={styles.more}>
        <Button quiet title={all ? 'Show less' : 'All versions'} onPress={() => setAll(!all)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 10, boxShadow: '0px 4px 16px rgba(40, 30, 30, 0.07)' },
  release: { gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  change: { fontSize: 14, lineHeight: 20 },
  more: { alignItems: 'flex-start', marginLeft: -8 },
});
