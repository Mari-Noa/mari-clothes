import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';

import { getMe, logout, type User } from './src/api/client';
import { AuthScreen } from './src/features/auth/AuthScreen';
import { ClosetScreen } from './src/features/closet/ClosetScreen';
import { ProfileScreen } from './src/features/settings/ProfileScreen';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { themes, type ThemeName } from './src/theme/themes';

function Root() {
  const { theme, setThemeName } = useTheme();
  // undefined = still checking for a saved login, null = logged out
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [tab, setTab] = useState<'closet' | 'profile'>('closet');

  const loadUser = () => getMe().then(setUser, () => setUser(null));
  useEffect(() => {
    loadUser();
  }, []);

  // The theme lives on the profile, so it follows the user to every device.
  useEffect(() => {
    if (user && user.theme in themes) setThemeName(user.theme as ThemeName);
  }, [user, setThemeName]);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {user === undefined && <ActivityIndicator color={theme.colors.accent} />}
      {user === null && <AuthScreen onLoggedIn={loadUser} />}
      {user && (
        <SafeAreaView style={styles.app}>
          <View style={styles.page}>
            {tab === 'closet' ? (
              <ClosetScreen />
            ) : (
              <ProfileScreen user={user} onChange={setUser} onLogout={() => logout().then(() => setUser(null))} />
            )}
          </View>
          <View style={[styles.tabs, { borderColor: theme.colors.muted }]} accessibilityRole="tablist">
            {(['closet', 'profile'] as const).map((name) => (
              <Pressable
                key={name}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === name }}
                onPress={() => setTab(name)}
                style={styles.tab}
              >
                <Text style={{ color: tab === name ? theme.colors.accent : theme.colors.muted, fontWeight: '600' }}>
                  {name === 'closet' ? 'Closet' : 'Profile'}
                </Text>
              </Pressable>
            ))}
          </View>
        </SafeAreaView>
      )}
      <StatusBar style="auto" />
    </View>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <Root />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  app: { flex: 1, width: '100%', maxWidth: 720 },
  page: { flex: 1, alignItems: 'stretch' },
  tabs: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 14 },
});
