import { loadTokens, saveTokens, type Tokens } from './tokens';

// Local dev talks to uvicorn directly; the production web build sets EXPO_PUBLIC_API_URL=/api.
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

export type User = {
  id: number;
  email: string;
  name: string;
  city: string | null;
  theme: string;
  photo_mode: 'banner' | 'background';
  vibe_cards: boolean;
  weekday_style?: boolean; // today's outfits: work pieces on weekdays, casual at the weekend
  morning_at?: string; // "07:30", in time_zone
  time_zone?: string;
  is_admin?: boolean;
};
export type Profile = Partial<
  Pick<User, 'name' | 'city' | 'theme' | 'photo_mode' | 'vibe_cards' | 'weekday_style' | 'morning_at' | 'time_zone'>
>;
export type Options = { colors: string[]; seasons: string[]; tags: string[]; warmths?: string[]; patterns?: string[] };
export type Section = { id: number; name: string; custom: boolean; item_count: number };
export type ItemFields = {
  name: string;
  section_id: number;
  brand: string | null;
  colors: string[];
  seasons: string[];
  tags: string[];
  warmth?: string | null; // optional: light, medium or warm
  pattern?: string | null; // optional: stripes, animal…; empty is plain
  rain_ok?: boolean; // false: outfits leave it home when rain is likely
};
export type Item = ItemFields & {
  id: number;
  named?: boolean; // false: no name was given, and name is made from its colour and kind ("Navy top")
  photo_status: 'none' | 'processing' | 'ready' | 'failed';
  thumb_url: string | null;
  photo_url: string | null;
  cutout_status: 'none' | 'processing' | 'ready' | 'failed';
  cutout_url: string | null;
  mask_url?: string | null; // white = kept, black = removed; for the cut-out editor
  wear_count: number;
  last_worn: string | null; // YYYY-MM-DD
  draft?: boolean; // from "Many photos", not in the closet until its details are filled in
  slot?: Slot | null; // only on outfit pieces: where it goes in the outfit picture
};
export type Slot = 'top' | 'bottom' | 'dress' | 'shoes' | 'coat' | 'bag' | 'jewelry';
export type ItemFilters = {
  section_id?: number;
  q?: string;
  color?: string;
  season?: string;
  tag?: string;
  drafts?: boolean; // only the photos from "Many photos" still waiting for their details
};
/** A photo ready to upload: a File/Blob on the web, a local file on phones. */
export type Photo = { uri: string; blob?: Blob };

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
      ...(body !== undefined && !(body instanceof FormData) && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body === undefined || body instanceof FormData ? (body as FormData | undefined) : JSON.stringify(body),
  });
  if (!response.ok) {
    const detail = await response.json().then(
      (j) => j.detail,
      () => null,
    );
    // FastAPI sends a list of problems when a field is invalid; show the first one.
    const message = Array.isArray(detail) ? detail[0]?.msg : detail;
    throw new ApiError(response.status, message ?? `The server answered ${response.status}`);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

// Refresh tokens work once, so calls that hit a 401 together all wait on the same refresh.
let refreshing: { token: string; fresh: Promise<Tokens> } | null = null;

function refresh(token: string): Promise<Tokens> {
  if (refreshing?.token !== token) {
    const fresh = request<Tokens>('/auth/refresh', 'POST', { refresh_token: token }).then(
      async (t) => (await saveTokens(t), t),
      async (refreshError) => {
        await saveTokens(null);
        throw refreshError;
      },
    );
    refreshing = { token, fresh };
  }
  return refreshing.fresh;
}

/** Calls the API as the logged-in user. The access token lasts 15 minutes, so on a 401 it refreshes once. */
async function authed<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const tokens = await loadTokens();
  if (!tokens) throw new ApiError(401, 'Not logged in');
  try {
    return await request<T>(path, method, body, tokens.access_token);
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401) throw e;
    const fresh = await refresh(tokens.refresh_token);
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
/** One-time codes that let a friend sign up, newest first. */
export type Invite = { code: string; used: boolean };
export const getInvites = () => authed<Invite[]>('/invites');
export const makeInvite = () => authed<Invite>('/invites', 'POST');

/** Photo links from the API are paths like /items/3/photo/thumb?…; this turns them into full addresses. */
export const photoSrc = (path: string) => `${API_URL}${path}`;

export const getOptions = () => request<Options>('/options');
export const getSections = () => authed<Section[]>('/sections');
export const addSection = (name: string) => authed<Section>('/sections', 'POST', { name });
export const deleteSection = (id: number) => authed<void>(`/sections/${id}`, 'DELETE');

export function getItems(filters: ItemFilters = {}) {
  const query = Object.entries(filters)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&');
  return authed<Item[]>(`/items${query ? `?${query}` : ''}`);
}

export const getItem = (id: number) => authed<Item>(`/items/${id}`);
/** draft: false finishes a "Many photos" draft; the server refuses it until every detail is there. */
export const updateItem = (id: number, fields: Partial<ItemFields> & { draft?: false }) =>
  authed<Item>(`/items/${id}`, 'PATCH', fields);
export const deleteItem = (id: number) => authed<void>(`/items/${id}`, 'DELETE');

export function addItem(fields: ItemFields, photo: Photo | null, removeBackground = true, draft = false) {
  const form = new FormData();
  form.append('data', JSON.stringify({ ...fields, remove_background: removeBackground, draft }));
  if (photo?.blob) form.append('photo', photo.blob, 'photo.jpg');
  // React Native's FormData sends a local file when given { uri, name, type }.
  else if (photo) form.append('photo', { uri: photo.uri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob);
  return authed<Item>('/items', 'POST', form);
}

export type Suggestion = { items: Item[]; reason: string };
/** Where a piece sits on a hand-built outfit: x, y and width, as parts (0-1) of the board, and how far it's turned. */
export type Spot = [number, number, number, number?];
export type Layout = Record<string, Spot>; // by item id
export type Outfit = { id: number; name: string; favorite: boolean; items: Item[]; layout?: Layout | null };

/** Outfit ideas: general, for an occasion (tag), or built around one item. */
export function getSuggestions(options: { tag?: string; item_id?: number; count?: number } = {}) {
  const query = Object.entries(options)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&');
  return authed<Suggestion[]>(`/outfits/suggestions${query ? `?${query}` : ''}`);
}
export const getOutfits = () => authed<Outfit[]>('/outfits');
export const saveOutfit = (items: Item[], name?: string, layout?: Layout) =>
  authed<Outfit>('/outfits', 'POST', { item_ids: items.map((i) => i.id), ...(name ? { name } : {}), layout });
/** 👎 on an idea: these pieces together count against future ideas, and this exact outfit won't come back. */
export const dislikeOutfit = (items: Item[]) =>
  authed<void>('/outfits/dislikes', 'POST', { item_ids: items.map((i) => i.id) });
export const updateOutfit = (id: number, changes: { name?: string; favorite?: boolean }) =>
  authed<Outfit>(`/outfits/${id}`, 'PATCH', changes);
export const deleteOutfit = (id: number) => authed<void>(`/outfits/${id}`, 'DELETE');

/** The picture to show on a card: the see-through cut-out when there is one, else the thumbnail. */
export const cardPhoto = (item: Item) => item.cutout_url ?? item.thumb_url;

export const removeBackground = (id: number) => authed<Item>(`/items/${id}/cutout`, 'POST');
export const keepOriginalPhoto = (id: number) => authed<Item>(`/items/${id}/cutout`, 'DELETE');
/** A brush dab from the cut-out editor: where on the photo (0-1), brush size (share of the width), erase or keep. */
export type Stroke = { x: number; y: number; r: number; erase: boolean };
export const editCutout = (id: number, strokes: Stroke[]) =>
  authed<Item>(`/items/${id}/cutout/edits`, 'POST', { strokes });

/** Today on the phone's own calendar (the server's clock may be in another time zone). */
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const wearItem = (id: number, day = today()) => authed<Item>(`/items/${id}/wears?day=${day}`, 'POST');
export const unwearItem = (id: number, day = today()) => authed<Item>(`/items/${id}/wears/${day}`, 'DELETE');
/** One call at a time on purpose: see the refresh shortcut in authed(). */
export async function wearOutfit(outfit: Outfit) {
  for (const item of outfit.items) await wearItem(item.id);
}

export type Person = { id: number; user_id: number; name: string };
export type Friends = { friends: Person[]; incoming: Person[]; outgoing: Person[] };
export type FriendCloset = { name: string; sections: Section[]; items: Item[] };

export const getFriends = () => authed<Friends>('/friends');
export const askFriend = (email: string) => authed<Friends>('/friends', 'POST', { email });
export const acceptFriend = (id: number) => authed<Friends>(`/friends/${id}/accept`, 'POST');
export const removeFriend = (id: number) => authed<Friends>(`/friends/${id}`, 'DELETE');
export const getFriendCloset = (userId: number) => authed<FriendCloset>(`/friends/${userId}/closet`);

export type Weather = { city: string; high: number; low: number; rain: number; sky: string; feel: string };
/** Outfit of the day: ideas for the weather in the profile's city (weather is null without a city). */
export const getToday = (count = 3) =>
  authed<{ weather: Weather | null; ideas: Suggestion[] }>(`/outfits/today?count=${count}`);

export type TripDay = { day: string; weather: Weather | null; items: Item[] };
export type Packing = { city: string; days: TripDay[]; pack: Item[] };
/** A packing list: an outfit per trip day for its forecast. An empty city means the one on the profile. */
export const getPacking = (city: string, start: string, end: string) =>
  authed<Packing>(`/outfits/packing?start=${start}&end=${end}${city ? `&city=${encodeURIComponent(city)}` : ''}`);

// Morning outfit notifications (web push). Phones: Android in Chrome, iPhone only once added to the Home Screen.
export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function pushSubscription() {
  const registration = await navigator.serviceWorker.ready;
  return { registration, subscription: await registration.pushManager.getSubscription() };
}
export const isPushOn = async () => pushSupported() && Boolean((await pushSubscription()).subscription);

/** Asks the phone for permission, then tells the server where to send. Throws with a message to show. */
export async function turnOnPush() {
  const { public_key } = await request<{ public_key: string }>('/push/key');
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked in settings');
  const { registration } = await pushSubscription();
  const key = Uint8Array.from(atob(public_key.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0));
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await authed<void>('/push/subscriptions', 'POST', subscription.toJSON());
}

export async function turnOffPush() {
  const { subscription } = await pushSubscription();
  if (!subscription) return;
  await authed<void>(`/push/subscriptions?endpoint=${encodeURIComponent(subscription.endpoint)}`, 'DELETE');
  await subscription.unsubscribe();
}

export const testPush = () => authed<{ sent: number }>('/push/test', 'POST');

// Admin panel: only answers for the emails listed in ADMIN_EMAILS on the server.
export type AdminCheck = { name: string; ok: boolean; detail: string };
export type AdminDisk = { pi: string; mount: string; size_bytes: number; free_bytes: number };
export type AdminPi = {
  name: string;
  ready: boolean;
  cpu: number | null;
  memory: number | null;
  temperature: number | null;
  uptime_seconds: number | null;
};
export type AdminOverview = {
  version: string;
  counts: Record<string, number | null>;
  checks: AdminCheck[];
  disks: AdminDisk[];
  pis: AdminPi[];
};
export type AdminUser = {
  id: number;
  name: string;
  email: string;
  city: string | null;
  created_at: string;
  items: number;
  outfits: number;
  friends: number;
  wears_this_week: number;
  photo_bytes: number;
  push_devices: number;
};
export type ProblemItem = { id: number; name: string; owner: string; photo_status: string; cutout_status: string };

export const getAdminOverview = () => authed<AdminOverview>('/admin/overview');
export const getAdminUsers = () => authed<AdminUser[]>('/admin/users');
export const getAdminCloset = (userId: number) => authed<FriendCloset>(`/admin/users/${userId}/closet`);
export const getProblems = () => authed<ProblemItem[]>('/admin/problems');
export const retryCutout = (itemId: number) => authed<Item>(`/admin/items/${itemId}/cutout`, 'POST');
