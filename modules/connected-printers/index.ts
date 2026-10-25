import { requireNativeModule } from 'expo';
import { Platform } from 'react-native';

export type ConnectedPrinter = {
  name: string;
  address: string;
  connected: boolean;
};

type NativeModule = {
  list(): Promise<ConnectedPrinter[]>;
};

export function listConnectedPrinters() {
  if (Platform.OS !== 'android') return Promise.resolve([]);
  const native = requireNativeModule<NativeModule>('ConnectedPrinters');
  return native.list();
}
