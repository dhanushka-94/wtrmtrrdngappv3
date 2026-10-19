import { CameraView, useCameraPermissions } from 'expo-camera';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { readerColors } from '@/components/reader-ui';

export function meterNumberFromQr(data: string) {
  const trimmed = data.trim();
  const match = trimmed.match(/WM-\d+/i);
  return (match?.[0] ?? trimmed).toUpperCase();
}

export function MeterScanner({ visible, onScanned, onClose }: { visible: boolean; onScanned: (meterNumber: string) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [locked, setLocked] = useState(false);

  function handleScan({ data }: { data: string }) {
    if (locked) return;
    const meterNumber = meterNumberFromQr(data);
    if (!meterNumber) return;
    setLocked(true);
    onScanned(meterNumber);
  }

  return (
    <Modal
      animationType="slide"
      visible={visible}
      onRequestClose={onClose}
      onShow={() => {
        setLocked(false);
        if (permission && !permission.granted && permission.canAskAgain) {
          requestPermission();
        }
      }}>
      <View style={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        <Text style={styles.title}>Scan meter QR</Text>
        <Text style={styles.help}>Point the camera at the meter sticker. The code is the meter number.</Text>
        {permission?.granted ? (
          <CameraView
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={locked ? undefined : handleScan}
            style={styles.camera}
          />
        ) : (
          <View style={styles.permission}>
            <Text style={styles.help}>
              {permission == null ? 'Checking the camera…' : 'The camera is needed to read the meter QR code.'}
            </Text>
            {permission && !permission.granted ? (
              <Pressable accessibilityRole="button" onPress={() => requestPermission()} style={styles.allow}>
                <Text style={styles.allowText}>{permission.canAskAgain ? 'Allow camera' : 'Camera is blocked in settings'}</Text>
              </Pressable>
            ) : null}
          </View>
        )}
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.close}>
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: '#102027',
    flex: 1,
    paddingHorizontal: 16,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },
  help: {
    color: '#D6E0E4',
    marginBottom: 16,
    marginTop: 8,
  },
  camera: {
    borderRadius: 16,
    flex: 1,
    overflow: 'hidden',
  },
  permission: {
    flex: 1,
    justifyContent: 'center',
  },
  allow: {
    alignItems: 'center',
    backgroundColor: readerColors.primary,
    borderRadius: 12,
    minHeight: 50,
    justifyContent: 'center',
  },
  allowText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  close: {
    alignItems: 'center',
    marginTop: 16,
    paddingVertical: 12,
  },
  closeText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
