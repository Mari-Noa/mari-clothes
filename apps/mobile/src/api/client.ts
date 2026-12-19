import { loadTokens, saveTokens, type Tokens } from './tokens';

// Local dev talks to uvicorn directly; the production web build sets EXPO_PUBLIC_API_URL=/api.
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

export type User = { id: number; email: string; name: string; city: string | null; theme: string };
export type Profile = Partial<Pick<User, 'name' | 'city' | 'theme'>>;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, method = 'GET', body?: unknown, token?: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const detail = await response.json().then((j) => j.detail, () => null);
    // FastAPI sends a list of problems when a field is invalid; show the first one.
    const message = Array.isArray(detail) ? detail[0]?.msg : detail;
    throw new ApiError(response.status, message ?? `The server answered ${response.status}`);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

/** Calls the API as the logged-in user. The access token lasts 15 minutes, so on a 401 it refreshes once. */
// shortcut: two calls refreshing at the same moment would log the user out; share one refresh promise
// once a screen makes parallel API calls.
async function authed<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const tokens = await loadTokens();
  if (!tokens) throw new ApiError(401, 'Not logged in');
  try {
    return await request<T>(path, method, body, tokens.access_token);
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401) throw e;
    const fresh = await request<Tokens>('/auth/refresh', 'POST', { refresh_token: tokens.refresh_token }).catch(
      async (refreshError) => {
        await saveTokens(null);
        throw refreshError;
      },
    );
    await saveTokens(fresh);
    return request<T>(path, method, body, fresh.access_token);
  }
}

export async function signup(data: { email: string; password: string; name: string; invite_code: string }) {
  await saveTokens(await request<Tokens>('/auth/signup', 'POST', data));
}

export async function login(email: string, password: string) {
  await saveTokens(await request<Tokens>('/auth/login', 'POST', { email, password }));
}

export async function logout() {
  const tokens = await loadTokens();
  await saveTokens(null);
  if (tokens) await request('/auth/logout', 'POST', { refresh_token: tokens.refresh_token }).catch(() => {});
}

export const getMe = () => authed<User>('/me');
export const updateMe = (profile: Profile) => authed<User>('/me', 'PATCH', profile);
