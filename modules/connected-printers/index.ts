import { requireNativeModule } from 'expo';
import { Platform } from 'react-native';

export type ConnectedPrinter = {
  name: string;
  address: string;
  connected: boolean;
};

/**
 * One printed item. Text lines use `t` (and `r` for a right-aligned value on the same line).
 * `rule` draws a full-width line, `box` opens/closes a bordered section (`heavy` for a thicker
 * border), and `hline` draws a divider inside a box.
 */
export type PrintLine = {
  t?: string;
  r?: string;
  a?: 'l' | 'c';
  b?: boolean;
  s?: 'big' | 'normal' | 'small';
  rule?: boolean;
  hline?: boolean;
  box?: 'start' | 'end';
  heavy?: boolean;
};

type NativeModule = {
  list(): Promise<ConnectedPrinter[]>;
  /** Renders the lines on the phone and sends them to the printer. Resolves with the transport used. */
  sendDocument(address: string, json: string): Promise<'spp' | 'ble'>;
};

function nativeModule() {
  return requireNativeModule<NativeModule>('ConnectedPrinters');
}

export function listConnectedPrinters() {
  if (Platform.OS !== 'android') return Promise.resolve([]);
  return nativeModule().list();
}

/** Prints the lines straight to a paired Bluetooth printer (Android only). */
export function sendDocumentToPrinter(address: string, lines: PrintLine[]) {
  if (Platform.OS !== 'android') {
    return Promise.reject(new Error('Direct Bluetooth printing is only available on Android.'));
  }
  return nativeModule().sendDocument(address, JSON.stringify(lines));
}
