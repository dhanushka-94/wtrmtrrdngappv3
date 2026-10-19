import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, materialCard, readerColors } from '@/components/reader-ui';

export function NoticeDialog({
  title,
  message,
  onClose,
  tone = 'error',
}: {
  title: string | null;
  message: string | null;
  onClose: () => void;
  tone?: 'error' | 'info';
}) {
  const visible = title != null && message != null;
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close message" onPress={onClose} style={styles.dismiss} />
        <View accessibilityViewIsModal accessibilityRole="alert" style={[materialCard, styles.card]}>
          <Text style={[styles.title, tone === 'info' && styles.infoTitle]}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <PrimaryButton label="OK" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  dismiss: {
    backgroundColor: 'rgba(18, 48, 56, 0.46)',
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  card: {
    maxWidth: 420,
    padding: 20,
    width: '100%',
    zIndex: 1,
  },
  title: {
    color: readerColors.danger,
    fontSize: 20,
    fontWeight: '500',
  },
  infoTitle: {
    color: readerColors.text,
  },
  message: {
    color: readerColors.text,
    fontSize: 16,
    lineHeight: 22,
    marginBottom: 20,
    marginTop: 8,
  },
});
