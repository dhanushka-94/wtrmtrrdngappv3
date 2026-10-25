import { Redirect, router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, isOfflineError } from '@/api/client';
import { getCustomer } from '@/api/readings';
import type { CustomerDetail, MeterCondition, ReadingAccuracy } from '@/api/types';
import { HeaderAction } from '@/components/app-header';
import { ConnectionBadge, ConnectionStrip } from '@/components/connection-status';
import { DeveloperCredit } from '@/components/developer-credit';
import { ErrorText, Field, materialCard, PrimaryButton, readerColors } from '@/components/reader-ui';
import { ReceiptSlip } from '@/components/receipt-slip';
import { issueReading, refreshTariffs, type IssuedReceipt } from '@/lib/billing';
import { formatColomboDateTime, formatDisplayDate, formatReading, numericReading, readingBlockReason, todayInColombo } from '@/lib/format';
import { printReceipt58, type ReceiptSlipData } from '@/lib/receipt-slip';
import { consumptionBetween, priceConsumption, type PriceResult, type TariffTable } from '@/lib/tariff';
import { useSession } from '@/state/session';
import { cachedCustomer, issuedBillsFor, loadOfflineStore, saveCustomerDetail, saveIssuedBill, type SavedBill } from '@/storage/offline';

const CONDITIONS: { value: MeterCondition; label: string }[] = [
  { value: 'good', label: 'Good' },
  { value: 'damaged', label: 'Damaged' },
  { value: 'broken', label: 'Broken' },
  { value: 'needs_repair', label: 'Needs repair' },
];

const ACCURACY: { value: ReadingAccuracy; label: string }[] = [
  { value: 'actual', label: 'Actual' },
  { value: 'estimated', label: 'Estimated' },
];

export default function CustomerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const customerId = Number(id);
  const { status, token, user, signOut } = useSession();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState('');
  const [notes, setNotes] = useState('');
  const [condition, setCondition] = useState<MeterCondition>('good');
  const [accuracy, setAccuracy] = useState<ReadingAccuracy>('actual');
  const [formError, setFormError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<IssuedReceipt | null>(null);
  const [issuedAt, setIssuedAt] = useState<string | null>(null);
  const [slipOpen, setSlipOpen] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [printed, setPrinted] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);
  const [savedBills, setSavedBills] = useState<SavedBill[]>([]);
  const [reprintSlip, setReprintSlip] = useState<ReceiptSlipData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [tariffs, setTariffs] = useState<TariffTable | null>(null);
  const [usingSavedCopy, setUsingSavedCopy] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={styles.headerActions}>
          <HeaderAction label="Home" onPress={() => router.navigate('/')} />
          <ConnectionBadge tone="onColor" />
        </View>
      ),
    });
  }, [navigation]);

  const load = useCallback(async () => {
    if (!token || !Number.isFinite(customerId)) {
      setError('This customer could not be opened.');
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const next = await getCustomer(token, customerId);
      await saveCustomerDetail(next);
      setDetail(next);
      setUsingSavedCopy(false);
      navigation.setOptions({ title: next.customer.name });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        await signOut();
        return;
      }
      if (isOfflineError(caught)) {
        const saved = await cachedCustomer(customerId);
        if (saved) {
          setDetail(saved);
          setUsingSavedCopy(true);
          navigation.setOptions({ title: saved.customer.name });
        } else {
          setError('This customer is not saved on the phone yet. Open the route once while online.');
        }
      } else {
        setError(caught instanceof ApiError ? caught.message : 'Could not load this customer.');
      }
    } finally {
      const stored = await loadOfflineStore();
      setTariffs(stored.tariffs);
      setSavedBills(await issuedBillsFor(customerId));
      setLoading(false);
    }
    refreshTariffs(token).then((next) => {
      if (next) setTariffs(next);
    }).catch(() => undefined);
  }, [customerId, navigation, signOut, token]);

  useEffect(() => {
    load();
  }, [load]);

  const minimum = Number(detail?.meter?.current_reading ?? 0);
  const blockReason = readingBlockReason(reading, minimum);
  const preview = useMemo(() => {
    if (!detail?.meter || !tariffs || !detail.customer.customer_type || blockReason) return null;
    return priceConsumption(
      tariffs,
      detail.customer.customer_type,
      consumptionBetween(Number(reading), minimum),
    );
  }, [blockReason, detail, minimum, reading, tariffs]);

  const previewSlip = useMemo(() => {
    if (!detail?.meter || !preview) return null;
    return slipForCustomer(detail, preview, {
      preview: true,
      previousReading: minimum,
      currentReading: Number(reading),
      readingDate: todayInColombo(),
      readerName: user?.name,
    });
  }, [detail, minimum, preview, reading, user?.name]);

  const issuedSlip = useMemo(() => {
    if (!detail?.meter || !receipt) return null;
    return slipForCustomer(detail, receipt, {
      preview: false,
      previousReading: receipt.previousReading,
      currentReading: receipt.currentReading,
      readingDate: todayInColombo(),
      billNumber: receipt.billNumber,
      dueDate: receipt.dueDate,
      issuedAt: issuedAt ?? undefined,
      readerName: user?.name,
      offlineNote: receipt.source === 'phone' ? 'Saved on this phone. Sent when online.' : undefined,
    });
  }, [detail, issuedAt, receipt, user?.name]);

  async function onSubmit() {
    if (!token || !detail?.meter || !tariffs) return;
    if (blockReason) {
      setFormError(blockReason);
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      const issued = await issueReading(
        {
          token,
          customerId: detail.customer.id,
          meterId: detail.meter.id,
          customerName: detail.customer.name,
          connectionNumber: detail.customer.connection_number,
          meterNumber: detail.meter.meter_number,
          customerType: detail.customer.customer_type,
          previousReading: minimum,
          currentReading: Number(reading),
          meterCondition: condition,
          readingAccuracy: accuracy,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
        tariffs,
      );
      const issuedAtLabel = formatColomboDateTime();
      await saveIssuedBill({
        customerId: detail.customer.id,
        readingDate: todayInColombo(),
        issuedAt: issuedAtLabel,
        billNumber: issued.billNumber,
        previousReading: issued.previousReading,
        currentReading: issued.currentReading,
        consumption: issued.consumption,
        waterCharges: issued.waterCharges,
        fixedCharge: issued.fixedCharge,
        otherCharges: issued.otherCharges,
        total: issued.total,
        dueDate: issued.dueDate,
        lines: issued.lines,
        readerName: user?.name,
        offline: issued.source === 'phone',
        customerName: detail.customer.name,
        connectionNumber: detail.customer.connection_number,
        address: detail.customer.address,
        phone: detail.customer.phone,
        meterNumber: detail.meter.meter_number,
        customerType: detail.customer.customer_type,
      });
      setSavedBills(await issuedBillsFor(detail.customer.id));
      setReceipt(issued);
      setIssuedAt(issuedAtLabel);
      setReprintSlip(null);
      setPrinted(false);
      setPrintError(null);
      setSlipOpen(true);
      setReading('');
      if (issued.source === 'server') {
        await load();
      } else if (detail.meter) {
        setDetail({
          ...detail,
          meter: { ...detail.meter, current_reading: issued.currentReading.toFixed(2) },
        });
      }
    } catch (caught) {
      setFormError(caught instanceof ApiError ? caught.message : 'Could not issue this bill.');
    } finally {
      setSubmitting(false);
    }
  }

  const activeSlip = reprintSlip ?? issuedSlip;

  function openReprint(slip: ReceiptSlipData) {
    setReprintSlip(slip);
    setPrintError(null);
    setSlipOpen(true);
  }

  async function onPrint(slip: ReceiptSlipData | null) {
    if (!slip) return;
    setPrinting(true);
    setPrintError(null);
    try {
      const didPrint = await printReceipt58(slip);
      if (didPrint) setPrinted(true);
    } catch (caught) {
      setPrintError(caught instanceof Error ? caught.message : 'Could not print this 58mm bill.');
    } finally {
      setPrinting(false);
    }
  }

  if (status !== 'signedIn' || !token) {
    return <Redirect href="/login" />;
  }

  if (loading && !detail) {
    return <ActivityIndicator color={readerColors.primary} style={styles.loader} />;
  }

  if (!detail) {
    return <Text style={styles.empty}>{error ?? 'Customer not found.'}</Text>;
  }

  return (
    <>
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
      <ConnectionStrip />
      <View style={[materialCard, styles.identity]}>
        <Text style={styles.name}>{detail.customer.name}</Text>
        <Text style={styles.account}>{detail.customer.connection_number}</Text>
        <Text style={styles.address}>{detail.customer.address}</Text>
        {detail.customer.phone ? <Text style={styles.meta}>{detail.customer.phone}</Text> : null}
        {detail.customer.customer_type ? (
          <View style={styles.typePill}>
            <Text style={styles.typeText}>{detail.customer.customer_type}</Text>
          </View>
        ) : null}
        {usingSavedCopy ? <Text style={styles.offline}>Showing the copy saved on this phone.</Text> : null}
      </View>

      {detail.meter ? (
        <View style={[materialCard, styles.card]}>
          <Text style={styles.cardLabel}>Previous reading</Text>
          <Text style={styles.current}>{formatReading(detail.meter.current_reading)}</Text>
          <Text style={styles.meta}>
            {detail.meter.meter_number} · {detail.meter.location_description || detail.meter.type}
          </Text>
        </View>
      ) : (
        <Text style={styles.empty}>This customer has no active meter.</Text>
      )}

      {detail.meter ? (
        <View style={[materialCard, styles.card]}>
          <Text style={styles.section}>New reading · {todayInColombo()}</Text>
          <Field
            label="Meter reading"
            keyboardType="number-pad"
            inputMode="numeric"
            autoCapitalize="none"
            autoCorrect={false}
            value={reading}
            onChangeText={(value) => setReading(numericReading(value))}
          />
          {previewSlip ? <ReceiptSlip slip={previewSlip} /> : null}
          {!tariffs ? <Text style={styles.offline}>Connect once so the tariff can be saved for offline bills.</Text> : null}
          <ErrorText message={formError} />
          <PrimaryButton label={submitting ? 'Issuing…' : 'Issue bill'} disabled={submitting || !tariffs} onPress={onSubmit} />
          {issuedSlip ? (
            <Pressable accessibilityRole="button" onPress={() => onPrint(issuedSlip)} disabled={printing} style={styles.reprintButton}>
              <Text style={styles.reprintText}>{printing ? 'Printing…' : 'Reprint issued receipt'}</Text>
            </Pressable>
          ) : null}
          <Text style={[styles.choiceLabel, styles.bottomChoiceLabel]}>Condition</Text>
          <View style={styles.choices}>
            {CONDITIONS.map((item) => (
              <Choice key={item.value} label={item.label} selected={condition === item.value} onPress={() => setCondition(item.value)} />
            ))}
          </View>
          <Text style={styles.choiceLabel}>Accuracy</Text>
          <View style={styles.choices}>
            {ACCURACY.map((item) => (
              <Choice key={item.value} label={item.label} selected={accuracy === item.value} onPress={() => setAccuracy(item.value)} />
            ))}
          </View>
          <Field label="Notes" value={notes} onChangeText={setNotes} maxLength={500} />
        </View>
      ) : null}

      <Text style={styles.section}>Issued bills</Text>
      {savedBills.length === 0 ? <Text style={styles.meta}>No issued bills on this phone yet.</Text> : null}
      {savedBills.map((bill) => (
        <IssuedBillRow
          key={`${bill.readingDate}-${bill.currentReading}-${bill.meterNumber}`}
          reading={bill.currentReading}
          date={bill.readingDate}
          consumption={bill.consumption}
          reader={bill.readerName}
          onReprint={() => openReprint(slipForSaved(bill))}
        />
      ))}

      <Text style={styles.section}>Recent readings</Text>
      {detail.recent_readings.length === 0 ? <Text style={styles.meta}>No earlier readings.</Text> : null}
      {detail.recent_readings.map((item) => (
        <View key={item.id} style={[materialCard, styles.history]}>
          <Text style={styles.historyReading}>{formatReading(item.reading)}</Text>
          <Text style={styles.meta}>
            {formatDisplayDate(item.date)} · {formatReading(item.consumption)} used units · {item.reader}
          </Text>
        </View>
      ))}
      <DeveloperCredit />
    </ScrollView>
    <Modal animationType="fade" transparent visible={slipOpen && activeSlip != null} onRequestClose={() => setSlipOpen(false)}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalCard, { paddingBottom: insets.bottom + 16 }]}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            {activeSlip ? <ReceiptSlip slip={activeSlip} /> : null}
            <ErrorText message={printError} />
            <PrimaryButton label={printActionLabel(printing, printed || reprintSlip != null)} disabled={printing} onPress={() => onPrint(activeSlip)} />
            <Pressable accessibilityRole="button" onPress={() => setSlipOpen(false)} style={styles.closeButton}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
    </>
  );
}

/** Customer details plus the priced reading, laid out as the 58mm bill. */
function slipForCustomer(
  detail: CustomerDetail,
  price: {
    consumption: number;
    waterCharges: number;
    fixedCharge: number;
    otherCharges: number;
    total: number;
    lines: PriceResult['lines'];
  },
  extra: {
    preview: boolean;
    previousReading: number;
    currentReading: number;
    readingDate: string;
    billNumber?: string;
    dueDate?: string;
    issuedAt?: string;
    readerName?: string;
    offlineNote?: string;
  },
): ReceiptSlipData {
  return {
    preview: extra.preview,
    billNumber: extra.billNumber,
    readingDate: extra.readingDate,
    issuedAt: extra.issuedAt,
    customerName: detail.customer.name,
    connectionNumber: detail.customer.connection_number,
    address: detail.customer.address,
    phone: detail.customer.phone,
    meterNumber: detail.meter?.meter_number ?? '',
    customerType: detail.customer.customer_type,
    previousReading: extra.previousReading,
    currentReading: extra.currentReading,
    usedUnits: price.consumption,
    waterCharges: price.waterCharges,
    fixedCharge: price.fixedCharge,
    otherCharges: price.otherCharges,
    total: price.total,
    dueDate: extra.dueDate,
    lines: price.lines,
    readerName: extra.readerName,
    offlineNote: extra.offlineNote,
  };
}

function slipForSaved(bill: SavedBill): ReceiptSlipData {
  return {
    preview: false,
    billNumber: bill.billNumber,
    readingDate: bill.readingDate,
    issuedAt: bill.issuedAt,
    customerName: bill.customerName,
    connectionNumber: bill.connectionNumber,
    address: bill.address,
    phone: bill.phone,
    meterNumber: bill.meterNumber,
    customerType: bill.customerType,
    previousReading: bill.previousReading,
    currentReading: bill.currentReading,
    usedUnits: bill.consumption,
    waterCharges: bill.waterCharges,
    fixedCharge: bill.fixedCharge ?? 0,
    otherCharges: bill.otherCharges,
    total: bill.total,
    dueDate: bill.dueDate,
    lines: bill.lines,
    readerName: bill.readerName,
    offlineNote: bill.offline ? 'Saved on this phone. Sent when online.' : undefined,
  };
}

function IssuedBillRow({
  reading,
  date,
  consumption,
  reader,
  onReprint,
}: {
  reading: string | number;
  date: string;
  consumption: string | number;
  reader?: string;
  onReprint?: () => void;
}) {
  return (
    <View style={[materialCard, styles.history]}>
      <View style={styles.historyTop}>
        <View style={styles.historyCopy}>
          <Text style={styles.historyReading}>{formatReading(reading)}</Text>
          <Text style={styles.meta}>
            {formatDisplayDate(date)} · {formatReading(consumption)} used units{reader ? ` · ${reader}` : ''}
          </Text>
        </View>
        {onReprint ? (
          <Pressable accessibilityRole="button" onPress={onReprint} style={styles.historyReprint}>
            <Text style={styles.historyReprintText}>Reprint</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function printActionLabel(printing: boolean, printed: boolean) {
  if (printing) return 'Printing…';
  if (printed) return 'Reprint issued receipt';
  return 'Print 58mm bill';
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      android_ripple={{ color: readerColors.primaryContainer }}
      style={[styles.choice, selected && styles.choiceSelected]}>
      <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  loader: {
    marginTop: 40,
  },
  content: {
    padding: 16,
  },
  identity: {
    padding: 16,
  },
  name: {
    color: readerColors.text,
    fontSize: 24,
    fontWeight: '400',
  },
  account: {
    color: readerColors.primary,
    fontWeight: '500',
    marginTop: 4,
  },
  headerActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    marginRight: 8,
  },
  meta: {
    color: readerColors.muted,
    marginTop: 4,
  },
  address: {
    color: readerColors.text,
    marginTop: 8,
  },
  typePill: {
    alignSelf: 'flex-start',
    backgroundColor: readerColors.primaryContainer,
    borderRadius: 8,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  typeText: {
    color: readerColors.onPrimaryContainer,
    fontSize: 13,
    fontWeight: '500',
    textTransform: 'capitalize',
  },
  card: {
    marginTop: 16,
    padding: 16,
  },
  cardLabel: {
    color: readerColors.muted,
    fontSize: 12,
    fontWeight: '500',
  },
  current: {
    color: readerColors.primary,
    fontSize: 36,
    fontWeight: '400',
  },
  section: {
    color: readerColors.text,
    fontSize: 22,
    fontWeight: '400',
    marginBottom: 8,
    marginTop: 18,
  },
  choiceLabel: {
    color: readerColors.text,
    fontWeight: '500',
    marginBottom: 8,
  },
  bottomChoiceLabel: {
    marginTop: 18,
  },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  choice: {
    backgroundColor: readerColors.card,
    borderColor: readerColors.line,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 32,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  choiceSelected: {
    backgroundColor: readerColors.primaryContainer,
    borderColor: readerColors.primary,
  },
  choiceText: {
    color: readerColors.text,
    fontWeight: '500',
  },
  choiceTextSelected: {
    color: readerColors.onPrimaryContainer,
  },
  success: {
    color: readerColors.ok,
    fontWeight: '500',
    marginBottom: 12,
  },
  history: {
    marginBottom: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  historyTop: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  historyCopy: {
    flex: 1,
  },
  historyReprint: {
    borderColor: readerColors.line,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  historyReprintText: {
    color: readerColors.primary,
    fontWeight: '500',
  },
  historyReading: {
    color: readerColors.text,
    fontSize: 16,
    fontWeight: '500',
  },
  empty: {
    color: readerColors.muted,
    margin: 16,
  },
  offline: {
    color: readerColors.primary,
    fontWeight: '500',
    marginTop: 10,
  },
  reprintButton: {
    alignItems: 'center',
    borderColor: readerColors.line,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
    marginTop: 12,
    minHeight: 40,
    paddingHorizontal: 24,
  },
  reprintText: {
    color: readerColors.primary,
    fontSize: 14,
    fontWeight: '500',
  },
  modalBackdrop: {
    backgroundColor: 'rgba(16, 32, 39, 0.55)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: readerColors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '92%',
    paddingTop: 16,
  },
  modalScroll: {
    paddingHorizontal: 16,
  },
  closeButton: {
    alignItems: 'center',
    marginTop: 12,
    paddingVertical: 12,
  },
  closeText: {
    color: readerColors.text,
    fontWeight: '500',
  },
});
