import { Redirect, useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, isOfflineError } from '@/api/client';
import { getDivisions, getMissedReadingsMonth, getTodayRoute, scanMeterQr } from '@/api/readings';
import type { DivisionListItem, MissedMonthReport, RouteCustomer, TodayRoute } from '@/api/types';
import { HeaderMenuButton } from '@/components/app-header';
import { ConnectionBadge, phoneIsOnline } from '@/components/connection-status';
import { NoticeDialog } from '@/components/notice-dialog';
import { DeveloperCredit } from '@/components/developer-credit';
import { MeterScanner, meterNumberFromQr } from '@/components/meter-scan';
import { BusyScreen } from '@/components/busy-screen';
import { ProfileAvatar } from '@/components/profile-avatar';
import { materialCard, readerColors, waterGradient } from '@/components/reader-ui';
import { SideMenu } from '@/components/side-menu';
import { syncQueuedReadings } from '@/lib/billing';
import { currentCycle, cycleLabel, previousCycle } from '@/lib/billing-cycle';
import { ALL_DIVISIONS, buildDivisionOptions, customerDivisionKey, validDivisionFilter } from '@/lib/divisions';
import { formatDisplayDate, formatLkr, formatReading } from '@/lib/format';
import { isSuperAdmin } from '@/lib/roles';
import { isDisconnectedCustomer } from '@/lib/customer-status';
import { localCyclesByCustomer, routeCustomerStatus, type ReadStatus } from '@/lib/reading-status';
import { useSession } from '@/state/session';
import { loadOfflineStore, markReadingsUploaded, pendingReadings, saveDivisions, saveMissedMonth, saveRoute } from '@/storage/offline';

export default function RouteScreen() {
  const { status, token, user, signOut } = useSession();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const loadedRoute = useRef(false);
  const [route, setRoute] = useState<TodayRoute | null>(null);
  const [query, setQuery] = useState('');
  const [divisionFilter, setDivisionFilter] = useState<string>(ALL_DIVISIONS);
  const [divisionList, setDivisionList] = useState<DivisionListItem[]>([]);
  const [divisionOpen, setDivisionOpen] = useState(false);
  const [readingFilter, setReadingFilter] = useState<ReadingFilter>('all');
  const [localCycles, setLocalCycles] = useState<Map<number, Set<string>>>(() => new Map());
  const [missedMonth, setMissedMonth] = useState<MissedMonthReport | null>(null);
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
    setLocalCycles(localCyclesByCustomer(saved.bills, saved.queue));
    setMissedMonth(saved.missedMonth ?? null);
    setRouteUpdatedAt(saved.activity.routeUpdatedAt);
    setReadingsUploadedAt(saved.activity.readingsUploadedAt);
    setDivisionList(saved.divisions ?? []);
    if (saved.route) {
      setRoute(saved.route);
      setDivisionFilter((current) => validDivisionFilter(current, saved.route?.customers ?? []));
    }
    return saved.route;
  }, []);

  const updateRoute = useCallback(async () => {
    if (!token || routeBusy || uploadBusy) return;
    setMenuOpen(false);
    if (!(await connected())) {
      setLoading(false);
      setNotice({
        title: 'No internet connection',
        message: 'The route was not downloaded. Connect to the internet and try again. Any route already saved on this phone is still available.',
      });
      return;
    }
    setRouteBusy(true);
    setRefreshing(true);
    setError(null);
    setRoutePercent(0);
    setRouteMessage('Downloading today’s route');
    try {
      const next = await getTodayRoute(
        token,
        (ratio) => {
          setRoutePercent(Math.min(90, Math.round(ratio * 90)));
        },
        { unrestricted: isSuperAdmin(user?.role) },
      );
      // If the division list cannot be loaded, keep the list saved on this phone.
      const apiDivisions = await getDivisions(token).catch((caught: unknown) => {
        if (caught instanceof ApiError && caught.status === 401) throw caught;
        return null;
      });
      const previous = previousCycle();
      const missedReport = previous
        ? await getMissedReadingsMonth(token, previous)
            .then((result) => ({
              month: result.month,
              customerIds: result.customers.map((customer) => customer.id),
            }))
            .catch((caught: unknown) => {
              if (caught instanceof ApiError && caught.status === 401) throw caught;
              return null;
            })
        : null;
      setRoutePercent(95);
      setRouteMessage('Saving the route on this phone');
      const updatedAt = await saveRoute(next);
      if (apiDivisions) {
        await saveDivisions(apiDivisions);
        setDivisionList(apiDivisions);
      }
      if (missedReport) {
        await saveMissedMonth(missedReport);
        setMissedMonth(missedReport);
      }
      setRouteUpdatedAt(updatedAt);
      setRoute(next);
      setDivisionFilter((current) => validDivisionFilter(current, next.customers ?? []));
      setRoutePercent(100);
      setRouteMessage('Route downloaded');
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
          message: 'The route was not downloaded. Connect to the internet and try again. Any route already saved on this phone is still available.',
        });
        return;
      }
      setError(caught instanceof ApiError ? caught.message : 'Could not download the route.');
      setRouteMessage('Route was not downloaded');
      await pause(900);
    } finally {
      setRouteBusy(false);
      setRefreshing(false);
      setLoading(false);
    }
  }, [routeBusy, signOut, token, uploadBusy, user?.role]);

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
        if ((!savedRoute || isSuperAdmin(user?.role)) && !loadedRoute.current) {
          loadedRoute.current = true;
          updateRoute();
        }
      });
    }, [navigation, restoreSaved, updateRoute, user?.role]),
  );

  const openCustomer = useCallback(
    (id: number) => {
      router.push({ pathname: '/customer/[id]', params: { id: String(id) } });
    },
    [router],
  );

  const openMissed = useCallback(() => {
    setMenuOpen(false);
    router.push('/missed');
  }, [router]);

  function routeMatches(scanned: string) {
    const upper = scanned.trim().toUpperCase();
    const extracted = meterNumberFromQr(scanned);
    return (route?.customers ?? []).filter((customer) => {
      const meter = customer.meter?.meter_number?.trim().toUpperCase();
      const account = customer.connection_number?.trim().toUpperCase();
      return Boolean(
        (meter && (upper.includes(meter) || extracted === meter)) ||
          (account && account.length > 4 && upper.includes(account)),
      );
    });
  }

  function openRouteMatch(scanned: string) {
    const matches = routeMatches(scanned);
    const label = matches.length === 1 ? matches[0].meter?.meter_number || meterNumberFromQr(scanned) : meterNumberFromQr(scanned);
    setQuery(label);
    if (matches.length === 1) {
      setError(null);
      openCustomer(matches[0].id);
      return 'opened' as const;
    }
    if (matches.length > 1) {
      setError(null);
      return 'several' as const;
    }
    return 'none' as const;
  }

  async function onScanned(raw: string) {
    setScanning(false);
    const scanned = raw.trim();
    if (!scanned) return;
    const label = meterNumberFromQr(scanned);
    let askedServer = false;
    if (token && (await phoneIsOnline())) {
      setError(null);
      setQuery(label);
      try {
        const found = await findMeterOnServer(token, scanned);
        askedServer = true;
        if (found?.customer?.id) {
          setQuery(found.meter?.meter_number || found.customer.name || label);
          openCustomer(found.customer.id);
          return;
        }
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 401) {
          await signOut();
          return;
        }
        if (caught instanceof ApiError && caught.status === 503) {
          setError(caught.message);
          return;
        }
        if (caught instanceof ApiError && !isOfflineError(caught)) {
          if (openRouteMatch(scanned) === 'none') setError(caught.message);
          return;
        }
      }
    }
    if (openRouteMatch(scanned) === 'none') {
      setError(askedServer ? `No customer found for ${label}.` : `No customer on today's route for ${label}.`);
    }
  }

  // These lists are computed once per change, not on every render or keystroke.
  const needle = query.trim().toLowerCase();
  const allCustomers = useMemo(() => route?.customers ?? [], [route]);
  const statusById = useMemo(() => {
    const map = new Map<number, ReadStatus>();
    for (const customer of allCustomers) map.set(customer.id, routeCustomerStatus(customer, localCycles, missedMonth));
    return map;
  }, [allCustomers, localCycles, missedMonth]);
  // Missed customers go under "Missed readings", except disconnected ones stay on the home list in red.
  const activeCustomers = useMemo(
    () =>
      allCustomers.filter((customer) => {
        if (statusById.get(customer.id) !== 'missed') return true;
        return isDisconnectedCustomer(customer);
      }),
    [allCustomers, statusById],
  );
  const missedCount = useMemo(
    () => allCustomers.filter((customer) => statusById.get(customer.id) === 'missed' && !isDisconnectedCustomer(customer)).length,
    [allCustomers, statusById],
  );
  const divisionOptions = useMemo(() => buildDivisionOptions(activeCustomers, divisionList), [activeCustomers, divisionList]);
  const activeDivision =
    divisionFilter === ALL_DIVISIONS || divisionOptions.some((option) => option.key === divisionFilter) ? divisionFilter : ALL_DIVISIONS;
  const selectedDivision = divisionOptions.find((option) => option.key === activeDivision);
  const customers = useMemo(
    () =>
      activeCustomers.filter((customer) => {
        if (activeDivision !== ALL_DIVISIONS && customerDivisionKey(customer) !== activeDivision) return false;
        if (!needle) return true;
        return [customer.name, customer.connection_number, customer.phone, customer.address, customer.meter?.meter_number]
          .join(' ')
          .toLowerCase()
          .includes(needle);
      }),
    [activeCustomers, activeDivision, needle],
  );
  const disconnectedCustomers = useMemo(() => customers.filter((customer) => isDisconnectedCustomer(customer)), [customers]);
  const readCustomers = useMemo(
    () => customers.filter((customer) => statusById.get(customer.id) === 'read' && !isDisconnectedCustomer(customer)),
    [customers, statusById],
  );
  const pendingCustomers = useMemo(
    () => customers.filter((customer) => statusById.get(customer.id) !== 'read' && !isDisconnectedCustomer(customer)),
    [customers, statusById],
  );
  const sections = useMemo(() => {
    if (readingFilter === 'disconnected') {
      return [{ key: 'disconnected', title: 'Disconnected', data: disconnectedCustomers }];
    }
    return (
      [
        readingFilter === 'read' ? null : { key: 'pending', title: 'Pending to read', data: pendingCustomers },
        readingFilter === 'all' && disconnectedCustomers.length > 0
          ? { key: 'disconnected', title: 'Disconnected', data: disconnectedCustomers }
          : null,
        readingFilter === 'pending' ? null : { key: 'read', title: 'Read this month', data: readCustomers },
      ] as const
    ).flatMap((section) => (section ? [section] : []));
  }, [disconnectedCustomers, pendingCustomers, readCustomers, readingFilter]);

  if (status !== 'signedIn' || !token) {
    return <Redirect href="/login" />;
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.readerRow}>
          <ProfileAvatar
            uri={user?.profile_photo_url}
            name={user?.name ?? route?.route_info.reader}
            size={44}
            accessibilityLabel="Reader profile photo"
          />
          <View style={styles.readerCopy}>
            <Text style={styles.reader}>Hi! {user?.name ?? route?.route_info.reader}</Text>
            <Text style={styles.meta}>
              {route
                ? `${formatDisplayDate(route.route_info.date)} · ${customers.length === activeCustomers.length ? activeCustomers.length : `${customers.length} of ${activeCustomers.length}`} customers`
                : 'Loading today’s customers'}
            </Text>
          </View>
        </View>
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
                setError((current) => (current?.startsWith('No customer') ? null : current));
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
                  setError((current) => (current?.startsWith('No customer') ? null : current));
                }}
                style={styles.clearSearch}>
                <Text style={styles.clearSearchMark}>×</Text>
              </Pressable>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Scan QR"
            android_ripple={{ color: 'rgba(255,255,255,0.24)' }}
            onPress={() => setScanning(true)}
            style={[styles.scan, waterGradient]}>
            <ScanMark />
          </Pressable>
        </View>
        {route ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filter by division"
              onPress={() => setDivisionOpen(true)}
              style={styles.divisionSelect}>
              <View style={styles.divisionSelectText}>
                <Text style={styles.divisionSelectLabel}>Division</Text>
                <Text style={styles.divisionSelectValue} numberOfLines={1}>
                  {activeDivision === ALL_DIVISIONS
                    ? `All divisions (${activeCustomers.length})`
                    : `${selectedDivision?.name ?? 'Division'} (${selectedDivision?.count ?? 0})`}
                </Text>
              </View>
              <Text style={styles.divisionCaret}>▾</Text>
            </Pressable>
            <View style={styles.filters}>
              <FilterChip label="All" count={customers.length} selected={readingFilter === 'all'} onPress={() => setReadingFilter('all')} />
              <FilterChip
                label="Pending"
                count={pendingCustomers.length}
                selected={readingFilter === 'pending'}
                onPress={() => setReadingFilter('pending')}
              />
              <FilterChip
                label="Read"
                count={readCustomers.length}
                selected={readingFilter === 'read'}
                onPress={() => setReadingFilter('read')}
              />
              {disconnectedCustomers.length > 0 ? (
                <FilterChip
                  label="Off"
                  count={disconnectedCustomers.length}
                  selected={readingFilter === 'disconnected'}
                  onPress={() => setReadingFilter('disconnected')}
                />
              ) : null}
            </View>
            {missedCount > 0 ? (
              <Pressable accessibilityRole="button" onPress={openMissed} style={styles.missedBanner}>
                <Text style={styles.missedBannerText}>
                  {missedCount} customer{missedCount === 1 ? '' : 's'} with missed readings
                </Text>
                <Text style={styles.missedBannerAction}>View</Text>
              </Pressable>
            ) : null}
          </>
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
          ListEmptyComponent={<Text style={styles.empty}>{error ?? 'No customers match that filter.'}</Text>}
          renderSectionHeader={({ section }) => (
            <Text style={styles.sectionTitle}>
              {section.title}
              {section.key === 'read' ? ` · ${cycleLabel(currentCycle())}` : ''} · {section.data.length}
            </Text>
          )}
          renderSectionFooter={({ section }) =>
            section.data.length === 0 ? (
              <Text style={styles.sectionEmpty}>
                {needle || activeDivision !== ALL_DIVISIONS
                  ? 'No customers match that filter.'
                  : section.key === 'pending'
                    ? route && route.customers.length === 0
                      ? "No customers on today's route."
                      : 'Everyone on this route is read for this month.'
                    : 'No customers read this month yet.'}
              </Text>
            ) : null
          }
          initialNumToRender={12}
          renderItem={({ item }) => {
            return <CustomerRow customer={item} status={statusById.get(item.id) ?? 'pending'} onOpen={openCustomer} />;
          }}
        />
      )}
      {error && route ? <Text style={styles.banner}>{error}</Text> : null}
      <MeterScanner visible={scanning} onScanned={onScanned} onClose={() => setScanning(false)} />
      {routeBusy || uploadBusy ? null : (
      <SideMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        pendingCount={pendingCount}
        missedCount={missedCount}
        onOpenMissed={openMissed}
        routeBusy={routeBusy}
        uploadBusy={uploadBusy}
        onUpdateRoute={updateRoute}
        onUploadReadings={uploadReadings}
        readerName={user?.name}
        readerPhotoUrl={user?.profile_photo_url}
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
        title={routeBusy ? 'Downloading route' : 'Uploading readings'}
        percent={routeBusy ? routePercent : uploadPercent}
        message={routeBusy ? routeMessage : uploadMessage}
      />
      <Modal transparent visible={divisionOpen} animationType="fade" onRequestClose={() => setDivisionOpen(false)}>
        <View style={styles.divisionBackdrop}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setDivisionOpen(false)} />
          <View style={[materialCard, styles.divisionSheet]}>
            <Text style={styles.divisionSheetTitle}>Division</Text>
            <ScrollView style={styles.divisionList}>
              {[{ key: ALL_DIVISIONS, name: 'All divisions', count: activeCustomers.length }, ...divisionOptions].map((item) => {
                const selected = activeDivision === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setDivisionFilter(item.key);
                      setDivisionOpen(false);
                    }}
                    style={[styles.divisionOption, selected && styles.divisionOptionSelected]}>
                    <Text style={[styles.divisionOptionLabel, selected && styles.divisionOptionLabelSelected]} numberOfLines={2}>
                      {item.name}
                    </Text>
                    <Text style={[styles.divisionOptionCount, selected && styles.divisionOptionLabelSelected]}>{item.count}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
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

function ScanMark() {
  return (
    <View style={scanMark.box}>
      <View style={[scanMark.corner, scanMark.topLeft]} />
      <View style={[scanMark.corner, scanMark.topRight]} />
      <View style={[scanMark.corner, scanMark.bottomLeft]} />
      <View style={[scanMark.corner, scanMark.bottomRight]} />
    </View>
  );
}

function RouteFooter() {
  return <DeveloperCredit />;
}

const CustomerRow = memo(function CustomerRow({
  customer,
  status,
  onOpen,
}: {
  customer: RouteCustomer;
  status: ReadStatus;
  onOpen: (id: number) => void;
}) {
  const wallet = Number(customer.wallet_balance);
  const hasWallet = Number.isFinite(wallet) && wallet > 0;
  const disconnected = isDisconnectedCustomer(customer);
  const read = status === 'read';
  const pill = disconnected
    ? { style: styles.statusDisconnected, textStyle: styles.statusDisconnectedText, label: 'Disconnected' }
    : read
      ? { style: styles.statusRead, textStyle: styles.statusReadText, label: 'Read' }
      : { style: styles.statusPending, textStyle: styles.statusPendingText, label: 'Pending' };
  return (
    <Pressable
      accessibilityRole="button"
      android_ripple={{ color: readerColors.primaryContainer }}
      onPress={() => onOpen(customer.id)}
      style={[materialCard, styles.row, disconnected && styles.rowDisconnected]}>
      <ProfileAvatar uri={customer.profile_photo_url} name={customer.name} size={48} accessibilityLabel={`${customer.name} photo`} />
      <View style={styles.rowBody}>
        <Text style={[styles.name, disconnected && styles.nameDisconnected]}>{customer.name}</Text>
        <Text style={[styles.meter, disconnected && styles.nameDisconnected]}>
          {customer.meter?.meter_number ?? 'No active meter'}
        </Text>
        <Text style={styles.address} numberOfLines={2}>
          {customer.address}
        </Text>
        <Text style={[styles.account, disconnected && styles.nameDisconnected]}>{customer.connection_number}</Text>
        {hasWallet ? <Text style={styles.wallet}>Outstanding {formatLkr(-wallet)}</Text> : null}
      </View>
      <View style={styles.readingCol}>
        <View style={[styles.statusPill, pill.style]}>
          <Text style={[styles.statusText, pill.textStyle]}>{pill.label}</Text>
        </View>
        {!disconnected ? (
          <>
            <Text style={styles.readingLabel}>{read ? 'This month' : 'Previous'}</Text>
            <Text style={styles.reading}>{formatReading(customer.meter?.current_reading)}</Text>
          </>
        ) : (
          <Text style={[styles.readingLabel, styles.nameDisconnected]}>Supply off</Text>
        )}
      </View>
    </Pressable>
  );
});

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

type ReadingFilter = 'all' | 'pending' | 'read' | 'disconnected';

const scanMark = StyleSheet.create({
  box: {
    height: 22,
    width: 22,
  },
  corner: {
    borderColor: '#FFFFFF',
    height: 8,
    position: 'absolute',
    width: 8,
  },
  topLeft: {
    borderLeftWidth: 2,
    borderTopWidth: 2,
    left: 0,
    top: 0,
  },
  topRight: {
    borderRightWidth: 2,
    borderTopWidth: 2,
    right: 0,
    top: 0,
  },
  bottomLeft: {
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    bottom: 0,
    left: 0,
  },
  bottomRight: {
    borderBottomWidth: 2,
    borderRightWidth: 2,
    bottom: 0,
    right: 0,
  },
});

const styles = StyleSheet.create({
  screen: {
    backgroundColor: readerColors.background,
    flex: 1,
  },
  header: {
    padding: 16,
    paddingBottom: 8,
  },
  readerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  readerCopy: {
    flex: 1,
  },
  reader: {
    color: readerColors.text,
    fontSize: 22,
    fontWeight: '400',
  },
  meta: {
    color: readerColors.muted,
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
  missedBanner: {
    alignItems: 'center',
    backgroundColor: readerColors.dangerContainer,
    borderRadius: 8,
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  missedBannerText: {
    color: readerColors.danger,
    flex: 1,
    fontWeight: '500',
  },
  missedBannerAction: {
    color: readerColors.danger,
    fontWeight: '700',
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
  divisionSelect: {
    alignItems: 'center',
    backgroundColor: readerColors.surfaceContainer,
    borderRadius: 16,
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  divisionSelectText: {
    flex: 1,
  },
  divisionSelectLabel: {
    color: readerColors.muted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  divisionSelectValue: {
    color: readerColors.text,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 2,
  },
  divisionCaret: {
    color: readerColors.muted,
    fontSize: 16,
    fontWeight: '700',
  },
  divisionBackdrop: {
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  divisionSheet: {
    maxHeight: '70%',
    overflow: 'hidden',
    paddingBottom: 8,
    paddingTop: 16,
    zIndex: 1,
  },
  divisionSheetTitle: {
    color: readerColors.text,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 8,
    paddingHorizontal: 16,
  },
  divisionList: {
    maxHeight: 420,
  },
  divisionOption: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  divisionOptionSelected: {
    backgroundColor: readerColors.primaryContainer,
  },
  divisionOptionLabel: {
    color: readerColors.text,
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
  },
  divisionOptionCount: {
    color: readerColors.muted,
    fontWeight: '700',
  },
  divisionOptionLabelSelected: {
    color: readerColors.primary,
  },
  filters: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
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
    borderRadius: 28,
    height: 56,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 56,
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
  rowDisconnected: {
    backgroundColor: readerColors.dangerContainer,
  },
  rowBody: {
    flex: 1,
  },
  name: {
    color: readerColors.text,
    fontSize: 16,
    fontWeight: '500',
  },
  nameDisconnected: {
    color: readerColors.danger,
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
  statusDisconnected: {
    backgroundColor: '#FFFFFF',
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
  statusDisconnectedText: {
    color: readerColors.danger,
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
  wallet: {
    color: readerColors.ok,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
  headerStatus: {
    marginRight: 12,
  },
});

async function findMeterOnServer(token: string, scanned: string) {
  const extracted = meterNumberFromQr(scanned);
  const attempts = extracted !== scanned.trim().toUpperCase() ? [scanned, extracted] : [scanned];
  for (const qrData of attempts) {
    try {
      return await scanMeterQr(token, qrData);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) continue;
      throw error;
    }
  }
  return null;
}
