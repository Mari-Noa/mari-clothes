import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { updateMe, type User } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { themes, type ThemeName } from '../../theme/themes';
import { Button, Chip, ChipRow, Field } from '../../ui';

/** Name, city (for weather outfits later) and app theme. */
export function ProfileScreen({
  user,
  onChange,
  onLogout,
}: {
  user: User;
  onChange: (u: User) => void;
  onLogout: () => void;
}) {
  const { theme } = useTheme();
  const [name, setName] = useState(user.name);
  const [city, setCity] = useState(user.city ?? '');
  const [themeName, setThemeName] = useState(user.theme);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  async function save() {
    try {
      onChange(await updateMe({ name, city: city.trim() || null, theme: themeName }));
      setMessage({ text: 'Saved', ok: true });
    } catch (e) {
      setMessage({ text: (e as Error).message, ok: false });
    }
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.surface, borderRadius: theme.radius }]}>
      <Text style={[styles.title, { color: theme.colors.text }]}>Hi {user.name}</Text>
      <Text style={{ color: theme.colors.muted }}>{user.email}</Text>
      <Field label="Name" value={name} onChangeText={setName} />
      <Field label="City (for weather outfits)" value={city} onChangeText={setCity} placeholder="Tel Aviv" />
      <Text style={{ color: theme.colors.muted }}>Theme</Text>
      <ChipRow>
        {(Object.keys(themes) as ThemeName[]).map((key) => (
          <Chip key={key} label={themes[key].name} selected={themeName === key} onPress={() => setThemeName(key)} />
        ))}
      </ChipRow>
      {message && <Text style={{ color: message.ok ? theme.colors.muted : theme.colors.danger }}>{message.text}</Text>}
      <Button title="Save" onPress={save} />
      <Button quiet title="Log out" onPress={onLogout} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 24, gap: 12, width: '100%', maxWidth: 400 },
  title: { fontSize: 24, fontWeight: '600' },
});
