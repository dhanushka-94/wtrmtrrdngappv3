import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const PRINTER_KEY = 'aquabill.printer';

export type SavedPrinter = {
  name: string;
  /** AirPrint URL on iOS; Bluetooth MAC (or bt://MAC) on Android. */
  url?: string;
  /** Bluetooth hardware address on Android. */
  address?: string;
};

export async function loadPrinter(): Promise<SavedPrinter | null> {
  const raw = await read(PRINTER_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SavedPrinter;
    if (!parsed?.name) return null;
    return normalizePrinter(parsed);
  } catch {
    return null;
  }
}

export async function savePrinter(printer: SavedPrinter) {
  await write(PRINTER_KEY, JSON.stringify(normalizePrinter(printer)));
}

export async function clearPrinter() {
  await remove(PRINTER_KEY);
}

export function printerMatchesSaved(
  device: { name: string; address?: string; url?: string },
  saved: SavedPrinter | null,
) {
  if (!saved) return false;
  if (device.address && saved.address && device.address.toUpperCase() === saved.address.toUpperCase()) {
    return true;
  }
  if (device.url && saved.url && device.url === saved.url) return true;
  return device.name === saved.name;
}

/** Value to pass to expo-print `printerUrl` (iOS). */
export function printerUrlForPrint(printer: SavedPrinter | null | undefined) {
  if (!printer?.url) return undefined;
  if (printer.url.startsWith('bt://')) return undefined;
  return printer.url;
}

function normalizePrinter(printer: SavedPrinter): SavedPrinter {
  const address = printer.address?.trim() || bluetoothAddressFromUrl(printer.url);
  const url =
    printer.url?.trim() ||
    (address ? `bt://${address}` : undefined);
  return {
    name: printer.name.trim(),
    ...(url ? { url } : {}),
    ...(address ? { address } : {}),
  };
}

function bluetoothAddressFromUrl(url: string | undefined) {
  if (!url) return undefined;
  const match = /^bt:\/\/(.+)$/i.exec(url.trim());
  return match?.[1]?.trim() || undefined;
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
