import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConnectionBadge } from '@/components/connection-status';
import { APP_BRAND, APP_TAGLINE } from '@/components/developer-credit';
import { readerColors, waterGradient } from '@/components/reader-ui';
import { APP_VERSION, versionLabel } from '@/lib/changelog';
import { formatActivityStamp } from '@/lib/format';

const MENU_WIDTH = 312;

export function SideMenu({
  open,
  onClose,
  pendingCount,
  routeBusy,
  uploadBusy,
  onUpdateRoute,
  onUploadReadings,
  onSignOut,
  readerName,
  routeUpdatedAt,
  readingsUploadedAt,
}: {
  open: boolean;
  onClose: () => void;
  pendingCount: number;
  routeBusy: boolean;
  uploadBusy: boolean;
  onUpdateRoute: () => void;
  onUploadReadings: () => void;
  onSignOut: () => void;
  readerName?: string | null;
  routeUpdatedAt?: string | null;
  readingsUploadedAt?: string | null;
}) {
  const insets = useSafeAreaInsets();
  const slide = useRef(new Animated.Value(-MENU_WIDTH)).current;
  const busy = routeBusy || uploadBusy;

  useEffect(() => {
    Animated.timing(slide, {
      toValue: open ? 0 : -MENU_WIDTH,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [open, slide]);

  function openScreen(path: '/settings' | '/about' | '/changelog') {
    onClose();
    router.push(path);
  }

  return (
    <Modal transparent visible={open} animationType="none" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Animated.View style={[styles.panel, { paddingBottom: insets.bottom + 8, transform: [{ translateX: slide }] }]}>
          <View style={[styles.brand, waterGradient, { paddingTop: insets.top + 20 }]}>
            <Text style={styles.title}>{APP_BRAND}</Text>
            <Text style={styles.tagline}>{APP_TAGLINE}</Text>
            <Text style={styles.subtitle}>{readerName ?? 'Meter reading'}</Text>
            <View style={styles.status}>
              <ConnectionBadge />
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.list}>
            <Text style={styles.section}>Work</Text>
            <MenuRow
              label="Update route"
              detail={`Download today’s customers\n${stampLine('Last updated', routeUpdatedAt)}`}
              disabled={busy}
              onPress={() => {
                onClose();
                onUpdateRoute();
              }}
            />
            <MenuRow
              label="Upload readings"
              detail={`${pendingCount === 0 ? 'No readings waiting' : `${pendingCount} reading${pendingCount === 1 ? '' : 's'} waiting`}\n${stampLine('Last uploaded', readingsUploadedAt)}`}
              disabled={busy}
              onPress={() => {
                onClose();
                onUploadReadings();
              }}
            />
            <Text style={styles.section}>App</Text>
            <MenuRow label="Settings" detail="Printer connection" onPress={() => openScreen('/settings')} />
            <MenuRow label="Changelog" detail={versionLabel(APP_VERSION)} onPress={() => openScreen('/changelog')} />
            <MenuRow label="About" detail="App details and contacts" onPress={() => openScreen('/about')} />
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={onSignOut} style={styles.signOut}>
            <Text style={styles.signOutText}>Log out</Text>
          </Pressable>
        </Animated.View>
        <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={onClose} style={styles.dismiss} />
      </View>
    </Modal>
  );
}

function stampLine(label: string, value: string | null | undefined) {
  const stamp = formatActivityStamp(value);
  return stamp ? `${label} ${stamp}` : `${label} not yet`;
}

function MenuRow({
  label,
  detail,
  disabled,
  onPress,
}: {
  label: string;
  detail: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      android_ripple={{ color: readerColors.primaryContainer }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.row, disabled && styles.rowDisabled]}>
      <View style={styles.rowCopy}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowDetail}>{detail}</Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    backgroundColor: 'rgba(23, 29, 30, 0.46)',
    flex: 1,
    flexDirection: 'row',
  },
  panel: {
    backgroundColor: readerColors.card,
    elevation: 3,
    width: MENU_WIDTH,
  },
  dismiss: {
    flex: 1,
  },
  brand: {
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
  title: {
    color: readerColors.onPrimary,
    fontSize: 22,
    fontWeight: '500',
  },
  tagline: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.84)',
    marginTop: 8,
  },
  status: {
    alignItems: 'flex-start',
    marginTop: 14,
  },
  list: {
    paddingBottom: 12,
    paddingTop: 8,
  },
  section: {
    color: readerColors.muted,
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.6,
    marginTop: 12,
    paddingHorizontal: 20,
    textTransform: 'uppercase',
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  rowDisabled: {
    opacity: 0.45,
  },
  rowCopy: {
    flex: 1,
  },
  rowLabel: {
    color: readerColors.text,
    fontSize: 16,
    fontWeight: '500',
  },
  rowDetail: {
    color: readerColors.muted,
    marginTop: 2,
  },
  chevron: {
    color: readerColors.muted,
    fontSize: 22,
  },
  signOut: {
    alignItems: 'center',
    borderTopColor: readerColors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginHorizontal: 20,
    paddingVertical: 16,
  },
  signOutText: {
    color: readerColors.danger,
    fontSize: 16,
    fontWeight: '500',
  },
});
