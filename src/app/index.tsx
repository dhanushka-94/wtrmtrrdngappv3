import { Redirect, useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, isOfflineError } from '@/api/client';
import { getTodayRoute } from '@/api/readings';
import type { RouteCustomer, TodayRoute } from '@/api/types';
import { HeaderMenuButton } from '@/components/app-header';
import { ConnectionBadge, phoneIsOnline } from '@/components/connection-status';
import { NoticeDialog } from '@/components/notice-dialog';
import { DeveloperCredit } from '@/components/developer-credit';
import { MeterScanner, meterNumberFromQr } from '@/components/meter-scan';
import { BusyScreen } from '@/components/busy-screen';
import { materialCard, readerColors, waterGradient } from '@/components/reader-ui';
import { SideMenu } from '@/components/side-menu';
import { syncQueuedReadings } from '@/lib/billing';
import { currentColomboMonthLabel, formatDisplayDate, formatReading, isCurrentColomboMonth } from '@/lib/format';
import { useSession } from '@/state/session';
import { loadOfflineStore, markReadingsUploaded, pendingReadings, saveRoute } from '@/storage/offline';

export default function RouteScreen() {
  const { status, token, user, signOut } = useSession();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const loadedRoute = useRef(false);
  const [route, setRoute] = useState<TodayRoute | null>(null);
  const [query, setQuery] = useState('');
  const [readingFilter, setReadingFilter] = useState<ReadingFilter>('all');
  const [readIds, setReadIds] = useState<Set<number>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [routeBusy, setRouteBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [routePercent, setRoutePercent] = useState<number | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [routeMessage, setRouteMessage] = useState<string | null>(null);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const [routeUpdatedAt, setRouteUpdatedAt] = useState<string | null>(null);
  const [readingsUploadedAt, setReadingsUploadedAt] = useState<string | null>(null);

  const restoreSaved = useCallback(async () => {
    const saved = await loadOfflineStore();
    setPendingCount(pendingReadings(saved).length);
    setReadIds(customersReadThisMonth(saved.bills, saved.queue));
    setRouteUpdatedAt(saved.activity.routeUpdatedAt);
    setReadingsUploadedAt(saved.activity.readingsUploadedAt);
    if (saved.route) setRoute(saved.route);
    return saved.route;
  }, []);

  const updateRoute = useCallback(async () => {
    if (!token || routeBusy || uploadBusy) return;
    setMenuOpen(false);
    if (!(await connected())) {
      setLoading(false);
      setNotice({
        title: 'No internet connection',
        message: 'The route was not updated. Connect to the internet and try again. Any route already saved on this phone is still available.',
      });
      return;
    }
    setRouteBusy(true);
    setRefreshing(true);
    setError(null);
    setRoutePercent(0);
    setRouteMessage('Downloading today’s route');
    try {
      const next = await getTodayRoute(token, (ratio) => {
        setRoutePercent(Math.min(90, Math.round(ratio * 90)));
      });
      setRoutePercent(95);
      setRouteMessage('Saving the route on this phone');
      const updatedAt = await saveRoute(next);
      setRouteUpdatedAt(updatedAt);
      setRoute(next);
      setRoutePercent(100);
      setRouteMessage('Route updated');
      await pause(800);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        await signOut();
        return;
      }
      const saved = await loadOfflineStore();
      if (isOfflineError(caught)) {
        if (saved.route) setRoute(saved.route);
        setNotice({
          title: 'No internet connection',
          message: 'The route was not updated. Connect to the internet and try again. Any route already saved on this phone is still available.',
        });
        return;
      }
      setError(caught instanceof ApiError ? caught.message : 'Could not update the route.');
      setRouteMessage('Route was not updated');
      await pause(900);
    } finally {
      setRouteBusy(false);
      setRefreshing(false);
      setLoading(false);
    }
  }, [routeBusy, signOut, token, uploadBusy]);

  const uploadReadings = useCallback(async () => {
    if (!token || uploadBusy || routeBusy) return;
    setMenuOpen(false);
    if (!(await connected())) {
      setNotice({
        title: 'No internet connection',
        message: 'Readings were not uploaded. Connect to the internet and try again. They stay saved on this phone.',
      });
      return;
    }
    setUploadBusy(true);
    setUploadPercent(0);
    setUploadMessage('Uploading saved readings');
    setSyncNote(null);
    try {
      const sync = await syncQueuedReadings(token, setUploadPercent);
      if (sync.synced === 0 && sync.failed === 0 && sync.pending > 0) {
        setNotice({
          title: 'No internet connection',
          message: 'Readings were not uploaded. Connect to the internet and try again. They stay saved on this phone.',
        });
        return;
      }
      setReadingsUploadedAt(await markReadingsUploaded());
      setPendingCount(sync.pending);
      setUploadPercent(100);
      if (sync.synced === 0 && sync.failed === 0 && sync.pending === 0) {
        setUploadMessage('No readings waiting');
      } else if (sync.failed > 0) {
        setUploadMessage(`Sent ${sync.synced}, ${sync.failed} still waiting`);
      } else {
        setUploadMessage(`Sent ${sync.synced} reading${sync.synced === 1 ? '' : 's'}`);
      }
      setSyncNote(sync.synced > 0 ? `Sent ${sync.synced} saved bill${sync.synced === 1 ? '' : 's'} to AquaBill.` : null);
      await pause(800);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        await signOut();
        return;
      }
      const saved = await loadOfflineStore();
      setPendingCount(pendingReadings(saved).length);
      if (isOfflineError(caught)) {
        setNotice({
          title: 'No internet connection',
          message: 'Readings were not uploaded. Connect to the internet and try again. They stay saved on this phone.',
        });
        return;
      }
      setUploadMessage(caught instanceof ApiError ? caught.message : 'Could not upload the readings.');
      await pause(900);
    } finally {
      setUploadBusy(false);
    }
  }, [routeBusy, signOut, token, uploadBusy]);

  useFocusEffect(
    useCallback(() => {
      navigation.setOptions({
        headerLeft: () => <HeaderMenuButton onPress={() => setMenuOpen(true)} />,
        headerRight: () => (
          <View style={styles.headerStatus}>
            <ConnectionBadge tone="onColor" />
          </View>
        ),
      });
      restoreSaved().then((savedRoute) => {
        setLoading(false);
        if (!savedRoute && !loadedRoute.current) {
          loadedRoute.current = true;
          updateRoute();
        }
      });
    }, [navigation, restoreSaved, updateRoute]),
  );

  function openCustomer(id: number) {
    router.push({ pathname: '/customer/[id]', params: { id: String(id) } });
  }

  function onScanned(raw: string) {
    setScanning(false);
    const scanned = raw.trim();
    const upper = scanned.toUpperCase();
    const matches = (route?.customers ?? []).filter((customer) => {
      const meter = customer.meter?.meter_number?.trim().toUpperCase();
      const account = customer.connection_number?.trim().toUpperCase();
      return Boolean(
        (meter && upper.includes(meter)) || (account && account.length > 4 && upper.includes(account)),
      );
    });
    const label = matches.length === 1 ? matches[0].meter?.meter_number || meterNumberFromQr(scanned) : meterNumberFromQr(scanned);
    setQuery(label);
    if (matches.length === 1) {
      openCustomer(matches[0].id);
      return;
    }
    setError(matches.length === 0 ? `No customer on today's route for ${label}.` : null);
  }

  const needle = query.trim().toLowerCase();
  const customers = (route?.customers ?? []).filter((customer) => {
    if (!needle) return true;
    return [customer.name, customer.connection_number, customer.phone, customer.address, customer.meter?.meter_number]
      .join(' ')
      .toLowerCase()
      .includes(needle);
  });
  const readCustomers = customers.filter((customer) => readThisMonth(customer, readIds));
  const pendingCustomers = customers.filter((customer) => !readThisMonth(customer, readIds));
  const sections = (
    [
      readingFilter === 'read' ? null : { key: 'pending', title: 'Pending to read', data: pendingCustomers },
      readingFilter === 'pending' ? null : { key: 'read', title: 'Read this month', data: readCustomers },
    ] as const
  ).flatMap((section) => (section ? [section] : []));

  if (status !== 'signedIn' || !token) {
    return <Redirect href="/login" />;
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.reader}>Hi! {user?.name ?? route?.route_info.reader}</Text>
        <Text style={styles.meta}>
          {route
            ? `${formatDisplayDate(route.route_info.date)} · ${customers.length === route.total_count ? route.total_count : `${customers.length} of ${route.total_count}`} customers`
            : 'Loading today’s customers'}
        </Text>
        {pendingCount > 0 ? <Text style={styles.pending}>{pendingCount} bill{pendingCount === 1 ? '' : 's'} waiting to sync</Text> : null}
        {syncNote ? <Text style={styles.pending}>{syncNote}</Text> : null}
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <TextInput
              accessibilityLabel="Search today’s route"
              placeholder="Search name, account, phone, or meter"
              placeholderTextColor={readerColors.muted}
              value={query}
              onChangeText={(value) => {
                setQuery(value);
                setError((current) => (current?.startsWith('No customer on today') ? null : current));
              }}
              style={styles.search}
            />
            {query.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                hitSlop={8}
                onPress={() => {
                  setQuery('');
                  setError((current) => (current?.startsWith('No customer on today') ? null : current));
                }}
                style={styles.clearSearch}>
                <Text style={styles.clearSearchMark}>×</Text>
              </Pressable>
            ) : null}
          </View>
          <Pressable accessibilityRole="button" android_ripple={{ color: 'rgba(255,255,255,0.24)' }} onPress={() => setScanning(true)} style={[styles.scan, waterGradient]}>
            <Text style={styles.scanLabel}>Scan QR</Text>
          </Pressable>
        </View>
        {route ? (
          <View style={styles.filters}>
            <FilterChip label="All" count={customers.length} selected={readingFilter === 'all'} onPress={() => setReadingFilter('all')} />
            <FilterChip label="Pending" count={pendingCustomers.length} selected={readingFilter === 'pending'} onPress={() => setReadingFilter('pending')} />
            <FilterChip label="Read" count={readCustomers.length} selected={readingFilter === 'read'} onPress={() => setReadingFilter('read')} />
          </View>
        ) : null}
      </View>
      {loading && !route ? (
        <ActivityIndicator color={readerColors.primary} style={styles.loader} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => String(item.id)}
          stickySectionHeadersEnabled={false}
          refreshing={refreshing}
          onRefresh={() => updateRoute()}
          contentContainerStyle={{ paddingBottom: insets.bottom + 16, paddingHorizontal: 16 }}
          ListFooterComponent={route ? RouteFooter : undefined}
          ListEmptyComponent={<Text style={styles.empty}>{error ?? 'No customers match that search.'}</Text>}
          renderSectionHeader={({ section }) => (
            <Text style={styles.sectionTitle}>
              {section.title}
              {section.key === 'read' ? ` · ${currentColomboMonthLabel()}` : ''} · {section.data.length}
            </Text>
          )}
          renderSectionFooter={({ section }) =>
            section.data.length === 0 ? (
              <Text style={styles.sectionEmpty}>
                {needle
                  ? 'No customers match that search.'
                  : section.key === 'pending'
                    ? 'Everyone on this route is read for this month.'
                    : 'No customers read this month yet.'}
              </Text>
            ) : null
          }
          renderItem={({ item }) => (
            <CustomerRow
              customer={item}
              read={readThisMonth(item, readIds)}
              onPress={() => openCustomer(item.id)}
            />
          )}
        />
      )}
      {error && route ? <Text style={styles.banner}>{error}</Text> : null}
      <MeterScanner visible={scanning} onScanned={onScanned} onClose={() => setScanning(false)} />
      {routeBusy || uploadBusy ? null : (
      <SideMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        pendingCount={pendingCount}
        routeBusy={routeBusy}
        uploadBusy={uploadBusy}
        onUpdateRoute={updateRoute}
        onUploadReadings={uploadReadings}
        readerName={user?.name}
        routeUpdatedAt={routeUpdatedAt}
        readingsUploadedAt={readingsUploadedAt}
        onSignOut={() => {
          setMenuOpen(false);
          signOut();
        }}
      />
      )}
      <NoticeDialog title={notice?.title ?? null} message={notice?.message ?? null} onClose={() => setNotice(null)} />
      <BusyScreen
        visible={routeBusy || uploadBusy}
        title={routeBusy ? 'Updating route' : 'Uploading readings'}
        percent={routeBusy ? routePercent : uploadPercent}
        message={routeBusy ? routeMessage : uploadMessage}
      />
    </View>
  );
}

async function connected() {
  try {
    return await phoneIsOnline();
  } catch {
    return true;
  }
}

function pause(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function RouteFooter() {
  return <DeveloperCredit />;
}

function CustomerRow({ customer, read, onPress }: { customer: RouteCustomer; read: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" android_ripple={{ color: readerColors.primaryContainer }} onPress={onPress} style={[materialCard, styles.row]}>
      <View style={styles.rowBody}>
        <Text style={styles.name}>{customer.name}</Text>
        <Text style={styles.meter}>{customer.meter?.meter_number ?? 'No active meter'}</Text>
        <Text style={styles.address} numberOfLines={2}>
          {customer.address}
        </Text>
        <Text style={styles.account}>{customer.connection_number}</Text>
      </View>
      <View style={styles.readingCol}>
        <View style={[styles.statusPill, read ? styles.statusRead : styles.statusPending]}>
          <Text style={[styles.statusText, read ? styles.statusReadText : styles.statusPendingText]}>{read ? 'Read' : 'Pending'}</Text>
        </View>
        <Text style={styles.readingLabel}>{read ? 'This month' : 'Previous'}</Text>
        <Text style={styles.reading}>{formatReading(customer.meter?.current_reading)}</Text>
      </View>
    </Pressable>
  );
}

function FilterChip({ label, count, selected, onPress }: { label: string; count: number; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{label}</Text>
      <Text style={[styles.chipCount, selected && styles.chipLabelSelected]}>{count}</Text>
    </Pressable>
  );
}

type ReadingFilter = 'all' | 'pending' | 'read';

function readThisMonth(customer: RouteCustomer, readIds: Set<number>) {
  return readIds.has(customer.id) || isCurrentColomboMonth(customer.last_reading?.date);
}

function customersReadThisMonth(
  bills: { customerId: number; readingDate: string; issuedAt: string }[],
  queue: { customerId: number; readingDate: string; offlineTimestamp: string; status: string }[],
) {
  const ids = new Set<number>();
  for (const bill of bills) {
    if (isCurrentColomboMonth(bill.readingDate) || isCurrentColomboMonth(bill.issuedAt)) ids.add(bill.customerId);
  }
  for (const reading of queue) {
    if (reading.status === 'failed') continue;
    if (isCurrentColomboMonth(reading.readingDate) || isCurrentColomboMonth(reading.offlineTimestamp)) ids.add(reading.customerId);
  }
  return ids;
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: readerColors.background,
    flex: 1,
  },
  header: {
    padding: 16,
    paddingBottom: 8,
  },
  reader: {
    color: readerColors.text,
    fontSize: 22,
    fontWeight: '400',
  },
  meta: {
    color: readerColors.muted,
    marginBottom: 12,
    marginTop: 2,
  },
  pending: {
    alignSelf: 'flex-start',
    backgroundColor: readerColors.warningContainer,
    borderRadius: 8,
    color: readerColors.warning,
    fontWeight: '500',
    marginBottom: 10,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    justifyContent: 'center',
  },
  search: {
    backgroundColor: readerColors.surfaceContainer,
    borderRadius: 28,
    color: readerColors.text,
    fontSize: 16,
    minHeight: 56,
    paddingLeft: 20,
    paddingRight: 48,
  },
  clearSearch: {
    alignItems: 'center',
    backgroundColor: readerColors.line,
    borderRadius: 14,
    height: 28,
    justifyContent: 'center',
    position: 'absolute',
    right: 14,
    width: 28,
  },
  clearSearchMark: {
    color: readerColors.text,
    fontSize: 20,
    lineHeight: 22,
    marginTop: -2,
  },
  filters: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  chip: {
    alignItems: 'center',
    backgroundColor: readerColors.surfaceContainer,
    borderRadius: 20,
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 10,
  },
  chipSelected: {
    backgroundColor: readerColors.primary,
  },
  chipLabel: {
    color: readerColors.text,
    fontWeight: '600',
  },
  chipCount: {
    color: readerColors.muted,
    fontWeight: '700',
  },
  chipLabelSelected: {
    color: readerColors.onPrimary,
  },
  sectionTitle: {
    color: readerColors.text,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
    marginBottom: 8,
    marginTop: 8,
    textTransform: 'uppercase',
  },
  sectionEmpty: {
    color: readerColors.muted,
    marginBottom: 12,
  },
  scan: {
    alignItems: 'center',
    borderRadius: 20,
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: 16,
  },
  scanLabel: {
    color: readerColors.onPrimary,
    fontWeight: '500',
  },
  loader: {
    marginTop: 32,
  },
  empty: {
    color: readerColors.muted,
    marginTop: 24,
    textAlign: 'center',
  },
  banner: {
    backgroundColor: '#FEE4E2',
    color: readerColors.danger,
    padding: 12,
  },
  row: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
    marginBottom: 8,
    overflow: 'hidden',
    padding: 16,
  },
  rowBody: {
    flex: 1,
  },
  name: {
    color: readerColors.text,
    fontSize: 16,
    fontWeight: '500',
  },
  readingCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  statusPill: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusRead: {
    backgroundColor: readerColors.okContainer,
  },
  statusPending: {
    backgroundColor: readerColors.warningContainer,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusReadText: {
    color: readerColors.ok,
  },
  statusPendingText: {
    color: readerColors.warning,
  },
  readingLabel: {
    color: readerColors.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  reading: {
    color: readerColors.primary,
    fontSize: 16,
    fontWeight: '500',
  },
  meter: {
    color: readerColors.text,
    fontWeight: '500',
    marginTop: 4,
  },
  address: {
    color: readerColors.muted,
    marginTop: 4,
  },
  account: {
    color: readerColors.muted,
    fontSize: 12,
    marginTop: 6,
  },
  headerStatus: {
    marginRight: 12,
  },
});
