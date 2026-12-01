import { router } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DeveloperCredit } from '@/components/developer-credit';
import { ProfileAvatar } from '@/components/profile-avatar';
import { readerColors } from '@/components/reader-ui';
import { APP_VERSION, versionLabel } from '@/lib/changelog';
import { formatActivityStamp } from '@/lib/format';

const MENU_WIDTH = 300;

type MenuIconName = NonNullable<SymbolViewProps['name']>;

const MENU_ICONS = {
  download: { ios: 'arrow.down.circle', android: 'download', web: 'download' },
  upload: { ios: 'arrow.up.circle', android: 'upload', web: 'upload' },
  missed: { ios: 'calendar.badge.exclamationmark', android: 'event_busy', web: 'event_busy' },
  rates: { ios: 'banknote', android: 'payments', web: 'payments' },
  settings: { ios: 'gearshape', android: 'settings', web: 'settings' },
  changelog: { ios: 'list.bullet.rectangle', android: 'history', web: 'history' },
  about: { ios: 'info.circle', android: 'info', web: 'info' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
} as const satisfies Record<string, MenuIconName>;


export function SideMenu({
  open,
  onClose,
  pendingCount,
  missedCount,
  onOpenMissed,
  routeBusy,
  uploadBusy,
  onUpdateRoute,
  onUploadReadings,
  onSignOut,
  readerName,
  readerPhotoUrl,
  routeUpdatedAt,
  readingsUploadedAt,
}: {
  open: boolean;
  onClose: () => void;
  pendingCount: number;
  missedCount: number;
  onOpenMissed: () => void;
  routeBusy: boolean;
  uploadBusy: boolean;
  onUpdateRoute: () => void;
  onUploadReadings: () => void;
  onSignOut: () => void;
  readerName?: string | null;
  readerPhotoUrl?: string | null;
  routeUpdatedAt?: string | null;
  readingsUploadedAt?: string | null;
}) {
  const insets = useSafeAreaInsets();
  const slide = useRef(new Animated.Value(-MENU_WIDTH)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const openRef = useRef(open);
  const [shown, setShown] = useState(open);
  const busy = routeBusy || uploadBusy;
  const name = readerName?.trim() || 'Meter reader';
  const waiting = pendingCount > 0 ? `${pendingCount} waiting to send` : 'Nothing waiting to send';

  openRef.current = open;

  useEffect(() => {
    if (open) setShown(true);
  }, [open]);

  useEffect(() => {
    if (!shown) return;
    const opening = openRef.current;
    Animated.parallel([
      Animated.timing(slide, {
        toValue: opening ? 0 : -MENU_WIDTH,
        duration: opening ? 240 : 180,
        easing: opening ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(fade, {
        toValue: opening ? 1 : 0,
        duration: opening ? 200 : 140,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished && !openRef.current) setShown(false);
    });
  }, [fade, open, shown, slide]);

  function openScreen(path: '/settings' | '/about' | '/changelog' | '/rates') {
    onClose();
    router.push(path);
  }

  if (!shown) return null;

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: fade }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={onClose} style={styles.dismiss} />
        </Animated.View>
        <Animated.View
          style={[
            styles.panel,
            { paddingBottom: Math.max(insets.bottom, 8), transform: [{ translateX: slide }] },
          ]}>
          <View style={[styles.header, { paddingTop: insets.top + 18 }]}>
            <ProfileAvatar uri={readerPhotoUrl} name={name} size={44} accessibilityLabel="Reader profile photo" />
            <View style={styles.headerCopy}>
              <Text numberOfLines={1} style={styles.reader}>
                {name}
              </Text>
              <Text style={styles.brand}>AquaBill</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close menu" hitSlop={8} onPress={onClose} style={styles.close}>
              <SymbolView name={MENU_ICONS.close} size={14} tintColor={readerColors.text} weight="semibold" />
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
            <Text style={styles.section}>Today</Text>
            <View style={styles.group}>
              <MenuItem
                icon={MENU_ICONS.download}
                label="Download route"
                detail="Today’s customers for this phone"
                stamp={stampLine('Downloaded', routeUpdatedAt)}
                disabled={busy}
                onPress={() => {
                  onClose();
                  onUpdateRoute();
                }}
              />
              <MenuItem
                icon={MENU_ICONS.upload}
                label="Upload readings"
                detail={waiting}
                stamp={stampLine('Sent', readingsUploadedAt)}
                badge={pendingCount > 0 ? String(pendingCount) : undefined}
                disabled={busy}
                onPress={() => {
                  onClose();
                  onUploadReadings();
                }}
              />
              <MenuItem
                icon={MENU_ICONS.missed}
                label="Missed readings"
                detail={missedCount > 0 ? 'Cannot be read until the office fixes them' : 'No missed readings'}
                badge={missedCount > 0 ? String(missedCount) : undefined}
                danger
                onPress={onOpenMissed}
              />
              <MenuItem
                icon={MENU_ICONS.rates}
                label="Rates"
                detail="Tariff for this estate"
                disabled={busy}
                onPress={() => openScreen('/rates')}
                last
              />
            </View>

            <Text style={styles.section}>More</Text>
            <View style={styles.group}>
              <MenuItem icon={MENU_ICONS.settings} label="Settings" detail="Printer" onPress={() => openScreen('/settings')} />
              <MenuItem
                icon={MENU_ICONS.changelog}
                label="Changelog"
                detail={versionLabel(APP_VERSION)}
                onPress={() => openScreen('/changelog')}
              />
              <MenuItem icon={MENU_ICONS.about} label="About" detail="App and contacts" onPress={() => openScreen('/about')} last />
            </View>
          </ScrollView>

          <Pressable accessibilityRole="button" onPress={onSignOut} style={styles.signOut}>
            <SymbolView
              name={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' }}
              size={18}
              tintColor={readerColors.danger}
              weight="medium"
            />
            <Text style={styles.signOutText}>Log out</Text>
          </Pressable>
          <DeveloperCredit />
        </Animated.View>
      </View>
    </Modal>
  );
}

function stampLine(label: string, value: string | null | undefined) {
  const stamp = formatActivityStamp(value);
  return stamp ? `${label} ${stamp}` : null;
}

function MenuItem({
  icon,
  label,
  detail,
  stamp,
  badge,
  danger,
  disabled,
  last,
  onPress,
}: {
  icon: MenuIconName;
  label: string;
  detail?: string | null;
  stamp?: string | null;
  badge?: string;
  danger?: boolean;
  disabled?: boolean;
  last?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      android_ripple={{ color: readerColors.primaryContainer }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.item, !last && styles.itemGap, pressed && styles.itemPressed, disabled && styles.disabled]}>
      <View style={[styles.mark, danger && styles.markDanger]}>
        <SymbolView
          name={icon}
          size={18}
          tintColor={danger ? readerColors.danger : readerColors.primary}
          weight="medium"
        />
      </View>
      <View style={styles.itemCopy}>
        <Text style={styles.itemLabel}>{label}</Text>
        {detail ? <Text style={styles.itemDetail}>{detail}</Text> : null}
        {stamp ? <Text style={styles.itemStamp}>{stamp}</Text> : null}
      </View>
      {badge ? (
        <View style={[styles.badge, danger && styles.badgeDanger]}>
          <Text style={[styles.badgeText, danger && styles.badgeTextDanger]}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(18, 48, 56, 0.36)',
  },
  dismiss: {
    flex: 1,
  },
  panel: {
    backgroundColor: readerColors.background,
    borderBottomRightRadius: 24,
    borderTopRightRadius: 24,
    bottom: 0,
    elevation: 8,
    left: 0,
    overflow: 'hidden',
    position: 'absolute',
    shadowColor: readerColors.text,
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    top: 0,
    width: MENU_WIDTH,
  },
  header: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    gap: 12,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  headerCopy: {
    flex: 1,
  },
  reader: {
    color: readerColors.text,
    fontSize: 18,
    fontWeight: '600',
  },
  brand: {
    color: readerColors.muted,
    fontSize: 13,
    marginTop: 1,
  },
  close: {
    alignItems: 'center',
    backgroundColor: readerColors.surfaceContainer,
    borderRadius: 16,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  scroll: {
    flex: 1,
  },
  list: {
    paddingBottom: 12,
    paddingTop: 16,
  },
  section: {
    color: readerColors.muted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 8,
    paddingHorizontal: 20,
    textTransform: 'uppercase',
  },
  group: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 8,
    marginHorizontal: 12,
    paddingVertical: 4,
  },
  item: {
    alignItems: 'center',
    borderRadius: 12,
    flexDirection: 'row',
    gap: 12,
    marginHorizontal: 4,
    minHeight: 56,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  itemGap: {
    marginBottom: 0,
  },
  itemPressed: {
    backgroundColor: readerColors.primaryContainer,
  },
  mark: {
    alignItems: 'center',
    backgroundColor: readerColors.primaryContainer,
    borderRadius: 10,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  markDanger: {
    backgroundColor: readerColors.dangerContainer,
  },
  itemCopy: {
    flex: 1,
  },
  itemLabel: {
    color: readerColors.text,
    fontSize: 16,
    fontWeight: '500',
  },
  itemDetail: {
    color: readerColors.muted,
    fontSize: 13,
    marginTop: 2,
  },
  itemStamp: {
    color: readerColors.muted,
    fontSize: 12,
    marginTop: 2,
  },
  badge: {
    alignItems: 'center',
    backgroundColor: readerColors.warningContainer,
    borderRadius: 11,
    minWidth: 22,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  badgeDanger: {
    backgroundColor: readerColors.dangerContainer,
  },
  badgeTextDanger: {
    color: readerColors.danger,
  },
  badgeText: {
    color: readerColors.warning,
    fontSize: 12,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.45,
  },
  signOut: {
    alignItems: 'center',
    borderTopColor: readerColors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'flex-start',
    marginHorizontal: 16,
    minHeight: 52,
    paddingHorizontal: 8,
  },
  signOutText: {
    color: readerColors.danger,
    fontSize: 16,
    fontWeight: '500',
  },
});
