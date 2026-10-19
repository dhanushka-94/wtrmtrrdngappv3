import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const PRINTER_KEY = 'aquabill.printer';

export type SavedPrinter = {
  name: string;
  url?: string;
};

export async function loadPrinter(): Promise<SavedPrinter | null> {
  const raw = await read(PRINTER_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SavedPrinter;
    if (!parsed?.name) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function savePrinter(printer: SavedPrinter) {
  await write(PRINTER_KEY, JSON.stringify(printer));
}

export async function clearPrinter() {
  await remove(PRINTER_KEY);
}

async function read(key: string) {
  if (Platform.OS === 'web') return globalThis.localStorage?.getItem(key) ?? null;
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
