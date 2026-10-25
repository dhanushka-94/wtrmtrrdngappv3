import { getNetworkStateAsync, useNetworkState } from 'expo-network';
import { StyleSheet, Text, View } from 'react-native';

import { readerColors } from '@/components/reader-ui';

export type ConnectionState = 'online' | 'offline' | 'checking';

export async function phoneIsOnline() {
  const network = await getNetworkStateAsync();
  if (network.isConnected === false || network.isInternetReachable === false || network.type === 'NONE') {
    return false;
  }
  return true;
}

export function useConnectionState(): ConnectionState {
  const network = useNetworkState();
  if (network.isConnected == null && network.isInternetReachable == null) return 'checking';
  if (network.isConnected === false || network.isInternetReachable === false || network.type === 'NONE') {
    return 'offline';
  }
  return 'online';
}

const LABELS: Record<ConnectionState, string> = {
  online: 'Online',
  offline: 'Offline',
  checking: 'Checking',
};

export function ConnectionBadge({ tone = 'light' }: { tone?: 'light' | 'onColor' }) {
  const state = useConnectionState();
  const onColor = tone === 'onColor';
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={`Connection: ${LABELS[state]}`}
      style={[styles.badge, onColor && styles.badgeOnColor]}>
      <View style={[styles.dot, dotStyle(state)]} />
      <Text style={[styles.badgeLabel, onColor ? styles.labelOnColor : labelStyle(state)]}>{LABELS[state]}</Text>
    </View>
  );
}

export function ConnectionStrip() {
  const state = useConnectionState();
  const detail =
    state === 'offline'
      ? 'Saved route and readings stay on this phone.'
      : state === 'online'
        ? 'AquaBill can send and receive data.'
        : 'Checking the connection.';
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={`${LABELS[state]}. ${detail}`}
      style={[styles.strip, stripStyle(state)]}>
      <View style={styles.stripRow}>
        <View style={[styles.dot, dotStyle(state)]} />
        <Text style={[styles.stripLabel, labelStyle(state)]}>{LABELS[state]}</Text>
      </View>
      <Text style={styles.stripDetail}>{detail}</Text>
    </View>
  );
}

function dotStyle(state: ConnectionState) {
  if (state === 'online') return styles.dotOnline;
  if (state === 'offline') return styles.dotOffline;
  return styles.dotChecking;
}

function labelStyle(state: ConnectionState) {
  if (state === 'online') return styles.labelOnline;
  if (state === 'offline') return styles.labelOffline;
  return styles.labelChecking;
}

function stripStyle(state: ConnectionState) {
  if (state === 'online') return styles.stripOnline;
  if (state === 'offline') return styles.stripOffline;
  return styles.stripChecking;
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: readerColors.line,
    borderWidth: 1,
    borderRadius: 999,
    flexDirection: 'row',
    gap: 6,
    minHeight: 28,
    paddingHorizontal: 10,
  },
  badgeOnColor: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderColor: 'rgba(255,255,255,0.28)',
  },
  badgeLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  labelOnColor: {
    color: '#FFFFFF',
  },
  dot: {
    borderRadius: 999,
    height: 8,
    width: 8,
  },
  dotOnline: {
    backgroundColor: readerColors.ok,
  },
  dotOffline: {
    backgroundColor: readerColors.danger,
  },
  dotChecking: {
    backgroundColor: readerColors.muted,
  },
  labelOnline: {
    color: readerColors.ok,
  },
  labelOffline: {
    color: readerColors.danger,
  },
  labelChecking: {
    color: readerColors.muted,
  },
  strip: {
    borderRadius: 12,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  stripOnline: {
    backgroundColor: readerColors.okContainer,
  },
  stripOffline: {
    backgroundColor: readerColors.dangerContainer,
  },
  stripChecking: {
    backgroundColor: readerColors.surfaceContainer,
  },
  stripRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  stripLabel: {
    fontSize: 15,
    fontWeight: '500',
  },
  stripDetail: {
    color: readerColors.muted,
    marginTop: 2,
  },
});
