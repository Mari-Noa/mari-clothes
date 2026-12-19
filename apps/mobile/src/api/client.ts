// Local dev talks to uvicorn directly; the production web build sets EXPO_PUBLIC_API_URL=/api.
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

export type Health = { status: string; version: string };

export async function getHealth(): Promise<Health> {
  const response = await fetch(`${API_URL}/health`);
  if (!response.ok) throw new Error(`API answered ${response.status}`);
  return response.json();
}
