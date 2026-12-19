import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { login, signup } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Field } from '../../ui';

/** Log in, or sign up with the invite code you got from Noa. */
export function AuthScreen({ onLoggedIn }: { onLoggedIn: () => void }) {
  const { theme } = useTheme();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [form, setForm] = useState({ email: '', password: '', name: '', invite_code: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value });

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') await login(form.email.trim(), form.password);
      else await signup({ ...form, email: form.email.trim(), invite_code: form.invite_code.trim() });
      onLoggedIn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.surface, borderRadius: theme.radius }]}>
      <Text style={[styles.title, { color: theme.colors.text }]}>
        {mode === 'login' ? 'Log in' : 'Create your closet'}
      </Text>
      {mode === 'signup' && (
        <Field label="Your name" value={form.name} onChangeText={set('name')} autoComplete="name" />
      )}
      <Field
        label="Email"
        value={form.email}
        onChangeText={set('email')}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
      />
      <Field
        label={mode === 'signup' ? 'Password (at least 8 characters)' : 'Password'}
        value={form.password}
        onChangeText={set('password')}
        secureTextEntry
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        onSubmitEditing={mode === 'login' ? submit : undefined}
      />
      {mode === 'signup' && (
        <Field label="Invite code" value={form.invite_code} onChangeText={set('invite_code')} autoCapitalize="none" />
      )}
      {error && (
        <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
          {error}
        </Text>
      )}
      <Button title={busy ? 'One moment…' : mode === 'login' ? 'Log in' : 'Sign up'} onPress={submit} disabled={busy} />
      <Button
        quiet
        title={mode === 'login' ? 'New here? Sign up with an invite code' : 'Already have an account? Log in'}
        onPress={() => {
          setMode(mode === 'login' ? 'signup' : 'login');
          setError(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 24, gap: 12, width: '100%', maxWidth: 400 },
  title: { fontSize: 24, fontWeight: '600' },
});
