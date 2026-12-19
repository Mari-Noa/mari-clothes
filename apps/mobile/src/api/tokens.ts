import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Phones keep tokens in the encrypted keychain; the web app can only use the browser's storage.
const KEY = 'mari-clothes-tokens';

export type Tokens = { access_token: string; refresh_token: string };

export async function loadTokens(): Promise<Tokens | null> {
  const raw = Platform.OS === 'web' ? localStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
  return raw ? (JSON.parse(raw) as Tokens) : null;
}

export async function saveTokens(tokens: Tokens | null): Promise<void> {
  if (Platform.OS === 'web') {
    if (tokens) localStorage.setItem(KEY, JSON.stringify(tokens));
    else localStorage.removeItem(KEY);
  } else if (tokens) {
    await SecureStore.setItemAsync(KEY, JSON.stringify(tokens));
  } else {
    await SecureStore.deleteItemAsync(KEY);
  }
}
