import { Modal, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { readerColors, waterGradient } from '@/components/reader-ui';

export function BusyScreen({
  visible,
  title,
  percent,
  message,
}: {
  visible: boolean;
  title: string;
  percent: number | null;
  message: string | null;
}) {
  const value = Math.max(0, Math.min(100, percent ?? 0));
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={() => undefined} statusBarTranslucent>
      <SafeAreaView
        accessibilityViewIsModal
        accessibilityLabel={`${value} percent. ${title}. ${message ?? ''}`}
        style={styles.safe}>
        <Text style={styles.kicker}>AquaBill</Text>
        <Text style={styles.percent}>{value}%</Text>
        <View style={styles.track}>
          <View style={[styles.fill, waterGradient, { width: `${value}%` }]} />
        </View>
        <Text style={styles.title}>{title}</Text>
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    backgroundColor: readerColors.background,
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  kicker: {
    color: readerColors.primary,
    fontSize: 14,
    fontWeight: '500',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  percent: {
    color: readerColors.primary,
    fontSize: 72,
    fontWeight: '400',
    marginTop: 8,
  },
  track: {
    backgroundColor: readerColors.surfaceContainer,
    borderRadius: 999,
    height: 12,
    marginTop: 8,
    overflow: 'hidden',
  },
  fill: {
    height: 12,
  },
  title: {
    color: readerColors.text,
    fontSize: 22,
    fontWeight: '400',
    marginTop: 20,
  },
  message: {
    color: readerColors.muted,
    fontSize: 16,
    marginTop: 8,
  },
});
