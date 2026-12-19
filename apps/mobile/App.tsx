import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { getMe, logout, type User } from './src/api/client';
import { AuthScreen } from './src/features/auth/AuthScreen';
import { ProfileScreen } from './src/features/settings/ProfileScreen';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { themes, type ThemeName } from './src/theme/themes';

function Root() {
  const { theme, setThemeName } = useTheme();
  // undefined = still checking for a saved login, null = logged out
  const [user, setUser] = useState<User | null | undefined>(undefined);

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
      {user && <ProfileScreen user={user} onChange={setUser} onLogout={() => logout().then(() => setUser(null))} />}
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
});
