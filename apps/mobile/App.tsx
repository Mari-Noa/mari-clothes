import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getHealth, type Health } from './src/api/client';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';

function HomeScreen() {
  const { theme } = useTheme();
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getHealth()
      .then(setHealth)
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View style={[styles.card, { backgroundColor: theme.colors.surface, borderRadius: theme.radius }]}>
        <Text style={[styles.title, { color: theme.colors.text }]}>Mari Clothes</Text>
        {health && (
          <Text style={{ color: theme.colors.muted }}>
            API is {health.status} (version {health.version})
          </Text>
        )}
        {error && <Text style={{ color: theme.colors.danger }}>Can't reach the API: {error}</Text>}
        {!health && !error && <Text style={{ color: theme.colors.muted }}>Checking the API…</Text>}
      </View>
      <StatusBar style="auto" />
    </View>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <HomeScreen />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { padding: 24, gap: 8, minWidth: 280 },
  title: { fontSize: 24, fontWeight: '600' },
});
