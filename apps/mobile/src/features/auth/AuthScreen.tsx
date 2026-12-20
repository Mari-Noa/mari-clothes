import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { login, signup } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Display, FadeIn, Field, Kicker, Text } from '../../ui';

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

  const c = theme.colors;
  return (
    <View style={styles.wrap}>
      <FadeIn style={styles.poster}>
        <Display size={48}>Mari Clothes</Display>
        <Kicker>Your closet, your outfits, your friends.</Kicker>
      </FadeIn>
      <FadeIn index={2} style={[styles.card, { backgroundColor: c.surface, borderRadius: theme.radius + 6 }]}>
        <View style={[styles.switch, { backgroundColor: c.background }]} accessibilityRole="tablist">
          {(['login', 'signup'] as const).map((m) => (
            <Pressable
              key={m}
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === m }}
              onPress={() => (setMode(m), setError(null))}
              style={[
                styles.switchTab,
                mode === m && { backgroundColor: c.surface, boxShadow: '0px 2px 8px rgba(40, 30, 30, 0.10)' },
              ]}
            >
              <Text style={[styles.switchText, { color: mode === m ? c.text : c.muted }]}>
                {m === 'login' ? 'Log in' : 'Sign up'}
              </Text>
            </Pressable>
          ))}
        </View>
        {mode === 'signup' && (
          <Field label="Your name" value={form.name} onChangeText={set('name')} autoComplete="name" />
        )}
        <Field
          label="Email"
          value={form.email}
          onChangeText={set('email')}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
        />
        <Field
          label={mode === 'signup' ? 'Password (8+ characters)' : 'Password'}
          value={form.password}
          onChangeText={set('password')}
          secureTextEntry
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          returnKeyType={mode === 'login' ? 'go' : 'next'}
          onSubmitEditing={mode === 'login' ? submit : undefined}
        />
        {mode === 'signup' && (
          <Field
            label="Invite code"
            value={form.invite_code}
            onChangeText={set('invite_code')}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={submit}
          />
        )}
        {error && (
          <Text accessibilityRole="alert" style={{ color: c.danger }}>
            {error}
          </Text>
        )}
        <Button
          title={busy ? 'One moment…' : mode === 'login' ? 'Log in' : 'Create my closet'}
          onPress={submit}
          disabled={busy}
        />
      </FadeIn>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: 420, gap: 28 },
  poster: { gap: 6, alignItems: 'center' },
  card: { padding: 24, gap: 14, boxShadow: '0px 12px 40px rgba(40, 30, 30, 0.08)' },
  switch: { flexDirection: 'row', padding: 4, gap: 4, borderRadius: 999 },
  switchTab: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 999 },
  switchText: { fontWeight: '600', fontSize: 14 },
});
