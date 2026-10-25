import { Redirect, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, isOfflineError } from '@/api/client';
import { phoneIsOnline } from '@/components/connection-status';
import { NoticeDialog } from '@/components/notice-dialog';
import { ErrorText, PrimaryButton, materialCard, readerColors } from '@/components/reader-ui';
import { refreshTariffs } from '@/lib/billing';
import { formatActivityStamp } from '@/lib/format';
import type { TariffGroup, TariffSlab, TariffTable } from '@/lib/tariff';
import { useSession } from '@/state/session';
import { loadOfflineStore } from '@/storage/offline';

export default function RatesScreen() {
  const { status, token, signOut } = useSession();
  const insets = useSafeAreaInsets();
  const [table, setTable] = useState<TariffTable | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);

  const loadSaved = useCallback(async () => {
    const saved = await loadOfflineStore();
    setTable(saved.tariffs);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSaved();
    }, [loadSaved]),
  );

  async function onSync() {
    if (!token || syncing) return;
    setError(null);
    setNote(null);
    if (!(await phoneIsOnline())) {
      setNotice({
        title: 'No internet connection',
        message: 'Rates were not updated. Connect to the internet and try again. Any rates already saved on this phone are still shown below.',
      });
      return;
    }
    setSyncing(true);
    try {
      const next = await refreshTariffs(token);
      if (next) {
        setTable(next);
        setNote('Rates updated.');
      } else {
        setNotice({
          title: 'No internet connection',
          message: 'Rates were not updated. Connect to the internet and try again. Any rates already saved on this phone are still shown below.',
        });
      }
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        await signOut();
        return;
      }
      if (isOfflineError(caught)) {
        setNotice({
          title: 'No internet connection',
          message: 'Rates were not updated. Connect to the internet and try again. Any rates already saved on this phone are still shown below.',
        });
        return;
      }
      setError(caught instanceof ApiError ? caught.message : 'Could not update the rates.');
    } finally {
      setSyncing(false);
    }
  }

  if (status !== 'signedIn' || !token) return <Redirect href="/login" />;

  const groups = table?.tariffs ?? [];
  const asOf = formatActivityStamp(table?.as_of) ?? table?.as_of ?? null;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <View style={[materialCard, styles.summary]}>
          <Text style={styles.kicker}>Current rates</Text>
          <Text style={styles.meta}>
            {table
              ? `${table.currency || 'LKR'} per ${table.unit || 'unit'}${asOf ? ` · ${asOf}` : ''}`
              : 'No rates saved on this phone yet'}
          </Text>
          {note ? <Text style={styles.note}>{note}</Text> : null}
          <ErrorText message={error} />
          <PrimaryButton label={syncing ? 'Syncing…' : 'Sync rates'} disabled={syncing} onPress={onSync} />
        </View>

        {groups.length === 0 ? (
          <Text style={styles.empty}>Sync rates to download the tariff table used for bills.</Text>
        ) : (
          groups.map((group) => <RateGroup key={group.customer_type} currency={table?.currency || 'LKR'} group={group} />)
        )}
      </ScrollView>
      <NoticeDialog title={notice?.title ?? null} message={notice?.message ?? null} onClose={() => setNotice(null)} />
    </View>
  );
}

function RateGroup({ group, currency }: { group: TariffGroup; currency: string }) {
  const slabs = [...(group.slabs ?? [])].sort((left, right) => left.tier_from - right.tier_from);
  return (
    <View style={[materialCard, styles.group]}>
      <Text style={styles.groupTitle}>{labelType(group.customer_type)}</Text>
      <View style={[styles.row, styles.head]}>
        <Text style={[styles.cell, styles.range, styles.headText]}>Units</Text>
        <Text style={[styles.cell, styles.amount, styles.headText]}>Rate</Text>
        <Text style={[styles.cell, styles.amount, styles.headText]}>Fixed</Text>
      </View>
      {slabs.map((slab, index) => (
        <View key={`${slab.tier_from}-${slab.tier_to ?? 'open'}-${index}`} style={[styles.row, index < slabs.length - 1 && styles.rowLine]}>
          <View style={styles.range}>
            <Text style={styles.rangeText}>{slabRange(slab)}</Text>
            {slab.name ? <Text style={styles.slabName}>{slab.name}</Text> : null}
          </View>
          <Text style={[styles.cell, styles.amount]}>{slab.tier_from === 0 && slab.tier_to === 0 ? '—' : money(currency, slab.rate_per_unit)}</Text>
          <Text style={[styles.cell, styles.amount]}>{Number(slab.fixed_charge) > 0 ? money(currency, slab.fixed_charge) : '—'}</Text>
        </View>
      ))}
    </View>
  );
}

function slabRange(slab: TariffSlab) {
  if (slab.tier_from === 0 && slab.tier_to === 0) return 'Fixed';
  if (slab.tier_to == null) return `${slab.tier_from}+`;
  return `${slab.tier_from}–${slab.tier_to}`;
}

function labelType(value: string) {
  const text = value.replace(/[_-]+/g, ' ').trim();
  return text ? text.replace(/\b\w/g, (letter) => letter.toUpperCase()) : 'Tariff';
}

function money(currency: string, value: number) {
  const amount = Number(value);
  const formatted = Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
  return `${currency} ${formatted}`;
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: readerColors.background,
    flex: 1,
  },
  content: {
    padding: 16,
  },
  summary: {
    padding: 16,
  },
  kicker: {
    color: readerColors.primary,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  meta: {
    color: readerColors.text,
    fontSize: 16,
    marginBottom: 12,
    marginTop: 6,
  },
  note: {
    color: readerColors.ok,
    fontWeight: '500',
    marginBottom: 12,
  },
  empty: {
    color: readerColors.muted,
    marginTop: 20,
    textAlign: 'center',
  },
  group: {
    marginTop: 12,
    overflow: 'hidden',
    paddingBottom: 4,
    paddingTop: 14,
  },
  groupTitle: {
    color: readerColors.text,
    fontSize: 18,
    fontWeight: '600',
    paddingHorizontal: 14,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  head: {
    marginTop: 8,
    paddingBottom: 6,
  },
  headText: {
    color: readerColors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  rowLine: {
    borderBottomColor: readerColors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cell: {
    color: readerColors.text,
    fontSize: 14,
  },
  range: {
    flex: 1.1,
  },
  rangeText: {
    color: readerColors.text,
    fontSize: 14,
    fontWeight: '500',
  },
  slabName: {
    color: readerColors.muted,
    fontSize: 12,
    marginTop: 2,
  },
  amount: {
    flex: 1,
    textAlign: 'right',
  },
});
