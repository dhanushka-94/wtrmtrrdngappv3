import { Redirect, router, useFocusEffect } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { RouteCustomer } from '@/api/types';
import { ProfileAvatar } from '@/components/profile-avatar';
import { materialCard, readerColors } from '@/components/reader-ui';
import { cycleLabel, previousCycle, shortCycleLabel } from '@/lib/billing-cycle';
import { isDisconnectedCustomer } from '@/lib/customer-status';
import { localCyclesByCustomer, routeCustomerMissedCycles, routeCustomerStatus } from '@/lib/reading-status';
import { useSession } from '@/state/session';
import { loadOfflineStore } from '@/storage/offline';

type MissedRow = { customer: RouteCustomer; months: string[] };

export default function MissedScreen() {
  const { status, token } = useSession();
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<MissedRow[] | null>(null);
  const [query, setQuery] = useState('');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadOfflineStore().then((saved) => {
        if (!active) return;
        const local = localCyclesByCustomer(saved.bills, saved.queue);
        const report = saved.missedMonth ?? null;
        const missed: MissedRow[] = (saved.route?.customers ?? [])
          .filter(
            (customer) =>
              routeCustomerStatus(customer, local, report) === 'missed' && !isDisconnectedCustomer(customer),
          )
          .map((customer) => ({ customer, months: routeCustomerMissedCycles(customer, local, report) }))
          .sort((a, b) => b.months.length - a.months.length || a.customer.name.localeCompare(b.customer.name));
        setRows(missed);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const needle = query.trim().toLowerCase();
  const visible = useMemo(() => {
    if (!rows) return [];
    if (!needle) return rows;
    return rows.filter(({ customer }) =>
      [customer.name, customer.connection_number, customer.phone, customer.address, customer.meter?.meter_number]
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [needle, rows]);

  const totalMonths = useMemo(() => (rows ?? []).reduce((sum, row) => sum + row.months.length, 0), [rows]);

  const openCustomer = useCallback((id: number) => {
    router.push({ pathname: '/customer/[id]', params: { id: String(id) } });
  }, []);

  if (status !== 'signedIn' || !token) {
    return <Redirect href="/login" />;
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>
          {rows ? `${rows.length} customer${rows.length === 1 ? '' : 's'} · ${totalMonths} missed month${totalMonths === 1 ? '' : 's'}` : 'Missed readings'}
        </Text>
        <Text style={styles.note}>
          Customers with no reading in {cycleLabel(previousCycle())} (and any earlier missed months). New readings cannot be added for these
          customers from the app. The office adds missed readings on the web. Then download the route again.
        </Text>
        <TextInput
          accessibilityLabel="Search missed readings"
          placeholder="Search name, account, phone, or meter"
          placeholderTextColor={readerColors.muted}
          value={query}
          onChangeText={setQuery}
          style={styles.search}
        />
      </View>
      <FlatList
        data={visible}
        keyExtractor={(item) => String(item.customer.id)}
        initialNumToRender={12}
        contentContainerStyle={{ paddingBottom: insets.bottom + 16, paddingHorizontal: 16 }}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {rows === null ? 'Loading…' : needle ? 'No missed readings match that search.' : 'No missed readings.'}
          </Text>
        }
        renderItem={({ item }) => <MissedCustomerRow customer={item.customer} months={item.months} onOpen={openCustomer} />}
      />
    </View>
  );
}

function missedMonthsText(months: string[]) {
  if (months.length === 0) return '';
  if (months.length <= 3) return months.map(shortCycleLabel).join(', ');
  return `${shortCycleLabel(months[0])} – ${shortCycleLabel(months[months.length - 1])}`;
}

const MissedCustomerRow = memo(function MissedCustomerRow({
  customer,
  months,
  onOpen,
}: {
  customer: RouteCustomer;
  months: string[];
  onOpen: (id: number) => void;
}) {
  const disconnected = isDisconnectedCustomer(customer);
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
      </View>
      <View style={styles.side}>
        <View style={[styles.pill, disconnected && styles.pillDisconnected]}>
          <Text style={[styles.pillText, disconnected && styles.nameDisconnected]}>
            {disconnected ? 'Disconnected' : `${months.length} month${months.length === 1 ? '' : 's'}`}
          </Text>
        </View>
        <Text style={[styles.sideLabel, disconnected && styles.nameDisconnected]}>{disconnected ? 'Supply off' : 'Missed'}</Text>
        <Text style={styles.sideValue}>{missedMonthsText(months)}</Text>
      </View>
    </Pressable>
  );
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
  title: {
    color: readerColors.text,
    fontSize: 20,
    fontWeight: '500',
  },
  note: {
    color: readerColors.muted,
    marginBottom: 12,
    marginTop: 4,
  },
  search: {
    backgroundColor: readerColors.surfaceContainer,
    borderRadius: 28,
    color: readerColors.text,
    fontSize: 16,
    minHeight: 56,
    paddingHorizontal: 20,
  },
  empty: {
    color: readerColors.muted,
    marginTop: 24,
    textAlign: 'center',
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
  side: {
    alignItems: 'flex-end',
    gap: 4,
    maxWidth: 120,
  },
  pill: {
    backgroundColor: readerColors.dangerContainer,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pillDisconnected: {
    backgroundColor: '#FFFFFF',
  },
  pillText: {
    color: readerColors.danger,
    fontSize: 11,
    fontWeight: '700',
  },
  sideLabel: {
    color: readerColors.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  sideValue: {
    color: readerColors.text,
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'right',
  },
});
