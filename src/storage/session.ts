import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { ReaderUser } from '@/api/types';

const TOKEN_KEY = 'aquabill.token';
const USER_KEY = 'aquabill.user';
const DAY_KEY = 'aquabill.signed-in-date';

export type SavedSession = {
  token: string;
  user: ReaderUser;
  signedInDate: string | null;
};

export async function loadSession(): Promise<SavedSession | null> {
  const token = await read(TOKEN_KEY);
  const userJson = await read(USER_KEY);
  if (!token || !userJson) return null;
  try {
    return { token, user: JSON.parse(userJson) as ReaderUser, signedInDate: await read(DAY_KEY) };
  } catch {
    return null;
  }
}

export async function saveSession(session: SavedSession) {
  await write(TOKEN_KEY, session.token);
  await write(USER_KEY, JSON.stringify(session.user));
  if (session.signedInDate) await write(DAY_KEY, session.signedInDate);
}

export async function clearSession() {
  await remove(TOKEN_KEY);
  await remove(USER_KEY);
  await remove(DAY_KEY);
}

async function read(key: string) {
  if (Platform.OS === 'web') {
    return globalThis.localStorage?.getItem(key) ?? null;
  }
  return SecureStore.getItemAsync(key);
}

async function write(key: string, value: string) {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function remove(key: string) {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}
