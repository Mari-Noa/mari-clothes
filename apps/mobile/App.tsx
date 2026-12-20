import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, SafeAreaView, StyleSheet, View } from 'react-native';

import { getMe, logout, type User } from './src/api/client';
import { AdminScreen } from './src/features/admin/AdminScreen';
import { AuthScreen } from './src/features/auth/AuthScreen';
import { ClosetScreen } from './src/features/closet/ClosetScreen';
import { FriendsScreen } from './src/features/friends/FriendsScreen';
import { OutfitsScreen } from './src/features/outfits/OutfitsScreen';
import { ProfileScreen } from './src/features/settings/ProfileScreen';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { themes, type ThemeName } from './src/theme/themes';
import { Text, ToastProvider } from './src/ui';

type Tab = 'closet' | 'outfits' | 'friends' | 'profile' | 'admin';
const TABS: Record<Tab, string> = {
  closet: 'Closet',
  outfits: 'Outfits',
  friends: 'Friends',
  profile: 'Me',
  admin: 'Admin',
};

function Root() {
  const { theme, setThemeName, setPhotoMode, setVibeCards, backdrop } = useTheme();
  // undefined = still checking for a saved login, null = logged out
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('closet');

  const loadUser = () => getMe().then(setUser, () => setUser(null));
  useEffect(() => {
    loadUser();
  }, []);

  // The theme lives on the profile, so it follows the user to every device.
  useEffect(() => {
    if (user && user.theme in themes) setThemeName(user.theme as ThemeName);
    if (user) setPhotoMode(user.photo_mode ?? 'banner');
    if (user) setVibeCards(user.vibe_cards ?? true);
  }, [user, setThemeName, setPhotoMode, setVibeCards]);

  const c = theme.colors;
  // On the web the browser bar, the notch area and the page behind the app follow the theme, not a fixed colour.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', c.background);
    document.body.style.backgroundColor = c.background;
  }, [c.background]);
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.background }]}>
      {backdrop && theme.photo && (
        <>
          <Image source={theme.photo} resizeMode="cover" style={styles.fill} accessibilityIgnoresInvertColors />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: `${c.background}66` }]} />
        </>
      )}
      {user === undefined && <ActivityIndicator style={styles.grow} color={c.accent} />}
      {user === null && (
        <View style={[styles.grow, styles.center]}>
          <AuthScreen onLoggedIn={loadUser} />
        </View>
      )}
      {user && (
        <View style={styles.grow}>
          <View style={styles.page}>
            {tab === 'closet' && <ClosetScreen userName={user.name} />}
            {tab === 'outfits' && <OutfitsScreen />}
            {tab === 'friends' && <FriendsScreen />}
            {tab === 'admin' && user.is_admin && <AdminScreen />}
            {tab === 'profile' && (
              <ProfileScreen user={user} onChange={setUser} onLogout={() => logout().then(() => setUser(null))} />
            )}
          </View>
          <View style={[styles.tabs, { backgroundColor: c.surface }]} accessibilityRole="tablist">
            {(Object.keys(TABS) as Tab[])
              .filter((name) => name !== 'admin' || user.is_admin)
              .map((name) => {
                const active = tab === name;
                return (
                  <Pressable
                    key={name}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => setTab(name)}
                    style={[styles.tab, active && { backgroundColor: c.soft }]}
                  >
                    <Text style={[styles.tabText, { color: active ? c.text : c.muted }]}>{TABS[name]}</Text>
                  </Pressable>
                );
              })}
          </View>
        </View>
      )}
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <Root />
      </ToastProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  // On the web a bundled photo brings its own pixel size, so stretch it explicitly or it stays small.
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  container: { flex: 1 },
  grow: { flex: 1, width: '100%', maxWidth: 960, alignSelf: 'center' },
  center: { alignItems: 'center', justifyContent: 'center', padding: 20 },
  page: { flex: 1, paddingHorizontal: 20, paddingTop: 20 },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 6,
    gap: 6,
    borderRadius: 999,
    boxShadow: '0px 8px 24px rgba(40, 30, 30, 0.10)',
  },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 999 },
  tabText: { fontWeight: '600', fontSize: 15 },
});
