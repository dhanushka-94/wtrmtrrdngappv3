import { Redirect, router, useLocalSearchParams, useNavigation } from 'expo-router';
import * as Linking from 'expo-linking';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, isOfflineError } from '@/api/client';
import { getCustomerPaymentBills } from '@/api/payments';
import { getCustomer, getCustomerHistory, getMeterLocation, updateMeterLocation } from '@/api/readings';
import type {
  CustomerDetail,
  CustomerHistory,
  CustomerPaymentBills,
  MeterCondition,
  MeterLocation,
  MissedMonthReport,
  ReadingAccuracy,
} from '@/api/types';
import { HeaderAction } from '@/components/app-header';
import { ConnectionBadge, ConnectionStrip } from '@/components/connection-status';
import { DeveloperCredit } from '@/components/developer-credit';
import { ProfileAvatar } from '@/components/profile-avatar';
import { ErrorText, Field, materialCard, PrimaryButton, readerColors } from '@/components/reader-ui';
import { ReceiptSlip } from '@/components/receipt-slip';
import { issueReading, refreshTariffs, type IssuedReceipt } from '@/lib/billing';
import { currentCycle, cycleLabel, cycleOfTimestamp, shortCycleLabel } from '@/lib/billing-cycle';
import {
  formatCoordPair,
  getPhoneCoords,
  getPhoneCoordsOptional,
  googleMapsNavigateUrl,
  type PhoneCoords,
} from '@/lib/device-location';
import {
  colomboDay,
  formatColomboDateTime,
  formatDisplayDate,
  formatLkr,
  formatReading,
  numericReading,
  readingBlockReason,
  todayInColombo,
} from '@/lib/format';
import { printReceipt58, type ReceiptSlipData } from '@/lib/receipt-slip';
import { isDisconnectedCustomer } from '@/lib/customer-status';
import { customerReadState, localCyclesByCustomer } from '@/lib/reading-status';
import { consumptionBetween, priceConsumption, type PriceResult, type TariffTable } from '@/lib/tariff';
import { useSession } from '@/state/session';
import {
  cachedCustomer,
  cachedOutstanding,
  issuedBillsFor,
  loadOfflineStore,
  saveCustomerDetail,
  saveCustomerOutstanding,
  saveIssuedBill,
  type CustomerOutstanding,
  type SavedBill,
} from '@/storage/offline';

/** How many earlier readings the customer screen lists. */
const PREVIOUS_READINGS_SHOWN = 3;

type PreviousReading = {
  key: string;
  date: string;
  previous: number;
  current: number;
  consumption: number;
  reader?: string;
};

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
  const [history, setHistory] = useState<CustomerHistory['readings'] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [tariffs, setTariffs] = useState<TariffTable | null>(null);
  const [usingSavedCopy, setUsingSavedCopy] = useState(false);
  const [outstanding, setOutstanding] = useState<CustomerOutstanding | null>(null);
  const [meterLocation, setMeterLocation] = useState<MeterLocation | null>(null);
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  /** Months of readings known from the saved route and this phone; filled once the saved data is read. */
  const [storedCycles, setStoredCycles] = useState<string[] | null>(null);
  /** Missed months from the saved route (server reading_status), used when the customer detail is not loaded. */
  const [storedServerMissed, setStoredServerMissed] = useState<string[] | null>(null);
  const [storedMissedMonth, setStoredMissedMonth] = useState<MissedMonthReport | null>(null);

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
      try {
        const payments = await getCustomerPaymentBills(token, customerId);
        const nextOutstanding = outstandingFromPayments(payments);
        setOutstanding(await saveCustomerOutstanding(customerId, nextOutstanding));
        if (payments.customer?.wallet_balance != null) {
          const withWallet = {
            ...next,
            customer: { ...next.customer, wallet_balance: payments.customer.wallet_balance },
          };
          setDetail(withWallet);
          await saveCustomerDetail(withWallet);
        }
      } catch (paymentsError) {
        if (!(paymentsError instanceof ApiError && paymentsError.status === 401)) {
          const savedOutstanding = await cachedOutstanding(customerId);
          if (savedOutstanding) setOutstanding(savedOutstanding);
        } else {
          throw paymentsError;
        }
      }
      try {
        setHistory((await getCustomerHistory(token, customerId)).readings ?? []);
      } catch (historyError) {
        if (historyError instanceof ApiError && historyError.status === 401) throw historyError;
        setHistory(null);
      }
      if (next.meter?.id) {
        try {
          const pin = await getMeterLocation(token, next.meter.id);
          setMeterLocation(pin);
          setLocationError(null);
        } catch (locationCaught) {
          if (locationCaught instanceof ApiError && locationCaught.status === 401) throw locationCaught;
          setMeterLocation(null);
        }
      } else {
        setMeterLocation(null);
      }
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        await signOut();
        return;
      }
      if (isOfflineError(caught)) {
        const saved = await cachedCustomer(customerId);
        if (saved) {
          setDetail(saved);
          setHistory(null);
          setUsingSavedCopy(true);
          navigation.setOptions({ title: saved.customer.name });
          setOutstanding(await cachedOutstanding(customerId));
          setMeterLocation(null);
        } else {
          setError('This customer is not saved on the phone yet. Open the route once while online.');
        }
      } else {
        setError(caught instanceof ApiError ? caught.message : 'Could not load this customer.');
      }
    } finally {
      const stored = await loadOfflineStore();
      setTariffs(stored.tariffs);
      const listed = stored.route?.customers.find((item) => item.id === customerId);
      const local = localCyclesByCustomer(stored.bills, stored.queue).get(customerId);
      setStoredCycles([cycleOfTimestamp(listed?.last_reading?.date), ...(local ?? [])]);
      setStoredServerMissed(listed?.reading_status?.missed_months ?? null);
      setStoredMissedMonth(stored.missedMonth ?? null);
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

  /** Readings this phone or the route already knows about, as months. */
  const knownCycles = useMemo(
    () => [
      ...(storedCycles ?? []),
      ...savedBills.map((bill) => cycleOfTimestamp(bill.readingDate)),
      ...(detail?.recent_readings ?? []).map((item) => cycleOfTimestamp(item.date)),
      ...(history ?? []).map((item) => cycleOfTimestamp(item.reading_date)),
    ],
    [detail?.recent_readings, history, savedBills, storedCycles],
  );
  const serverMissed = detail?.reading_status?.missed_months ?? storedServerMissed;
  const { missed: missedMonths } = useMemo(
    () => customerReadState(knownCycles, serverMissed, storedMissedMonth, customerId),
    [knownCycles, customerId, serverMissed, storedMissedMonth],
  );
  /** Missed months can only be entered from the web office, so the app blocks every new reading for this customer. */
  const missedBlocked = storedCycles != null && missedMonths.length > 0;
  const readingDate = todayInColombo();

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
      readingDate,
      readerName: user?.name,
      readerPhone: user?.phone,
      outstanding: receiptOutstanding(outstanding?.totalOutstanding, detail.customer.wallet_balance),
    });
  }, [detail, minimum, outstanding?.totalOutstanding, preview, reading, readingDate, user?.name, user?.phone]);

  const issuedSlip = useMemo(() => {
    if (!detail?.meter || !receipt) return null;
    return slipForCustomer(detail, receipt, {
      preview: false,
      previousReading: receipt.previousReading,
      currentReading: receipt.currentReading,
      readingDate: todayInColombo(),
      billNumber: receipt.billNumber,
      paymentReceiptNumber: receipt.paymentReceiptNumber,
      dueDate: receipt.dueDate,
      issuedAt: issuedAt ?? undefined,
      readerName: user?.name,
      readerPhone: user?.phone,
      offlineNote: receipt.source === 'phone' ? 'Saved on this phone. Sent when online.' : undefined,
      outstanding: receiptOutstanding(outstanding?.totalOutstanding, detail.customer.wallet_balance),
    });
  }, [detail, issuedAt, outstanding?.totalOutstanding, receipt, user?.name, user?.phone]);

  /**
   * Every earlier reading we know about: the server's last 12 when online, otherwise the 5 saved with
   * the customer. Readings billed from this phone are listed under "Issued bills" instead.
   */
  const previousReadings = useMemo<PreviousReading[]>(() => {
    const rows: PreviousReading[] =
      history && history.length > 0
        ? history.map((item) => ({
            key: `${item.reading_date}-${item.current_reading}`,
            date: item.reading_date,
            previous: Number(item.previous_reading),
            current: Number(item.current_reading),
            consumption: Number(item.consumption),
            reader: item.reader_name ?? undefined,
          }))
        : (detail?.recent_readings ?? []).map((item) => ({
            key: String(item.id),
            date: item.date,
            previous: Number(item.reading) - Number(item.consumption),
            current: Number(item.reading),
            consumption: Number(item.consumption),
            reader: item.reader || undefined,
          }));
    const issued = new Set(savedBills.map((bill) => `${colomboDay(bill.readingDate)}|${Number(bill.currentReading)}`));
    return rows.filter((row) => !issued.has(`${colomboDay(row.date)}|${row.current}`)).slice(0, PREVIOUS_READINGS_SHOWN);
  }, [detail?.recent_readings, history, savedBills]);

  /** Receipt for an earlier reading. Charges are recalculated from the stored rates. */
  function slipForPrevious(row: PreviousReading): ReceiptSlipData | null {
    if (!detail?.meter || !tariffs || !detail.customer.customer_type) return null;
    if (![row.previous, row.current, row.consumption].every(Number.isFinite)) return null;
    const price = priceConsumption(tariffs, detail.customer.customer_type, row.consumption);
    if (!price) return null;
    return slipForCustomer(detail, price, {
      preview: false,
      previousReading: row.previous,
      currentReading: row.current,
      readingDate: colomboDay(row.date),
      readerName: row.reader,
    });
  }

  function applyMeterPin(pin: MeterLocation) {
    setMeterLocation(pin);
    setDetail((current) => {
      if (!current?.meter) return current;
      const coords = savedCoords(pin);
      return {
        ...current,
        meter: {
          ...current.meter,
          gps_latitude: coords ? String(coords.latitude) : null,
          gps_longitude: coords ? String(coords.longitude) : null,
        },
      };
    });
  }

  async function refreshMeterPin(meterId: number) {
    const pin = await getMeterLocation(token!, meterId);
    applyMeterPin(pin);
    return pin;
  }

  async function onSaveMeterPin() {
    if (!token || !detail?.meter) return;
    setLocationBusy(true);
    setLocationError(null);
    try {
      const coords = await getPhoneCoords();
      await updateMeterLocation(token, detail.meter.id, {
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      await refreshMeterPin(detail.meter.id);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        await signOut();
        return;
      }
      setLocationError(
        caught instanceof ApiError
          ? caught.message
          : caught instanceof Error
            ? caught.message
            : 'Could not save the meter pin.',
      );
    } finally {
      setLocationBusy(false);
    }
  }

  async function onClearMeterPin() {
    if (!token || !detail?.meter) return;
    setLocationBusy(true);
    setLocationError(null);
    try {
      await updateMeterLocation(token, detail.meter.id, {
        latitude: null,
        longitude: null,
      });
      await refreshMeterPin(detail.meter.id);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        await signOut();
        return;
      }
      setLocationError(caught instanceof ApiError ? caught.message : 'Could not clear the meter pin.');
    } finally {
      setLocationBusy(false);
    }
  }

  async function onNavigateToMeter() {
    const pin = navigateCoords(meterLocation, detail?.meter ?? null);
    if (!pin) {
      setLocationError('This meter has no GPS pin to navigate to.');
      return;
    }
    setLocationError(null);
    const url =
      meterLocation?.maps_url && String(meterLocation.maps_url).trim()
        ? String(meterLocation.maps_url)
        : googleMapsNavigateUrl(pin);
    try {
      await Linking.openURL(url);
    } catch {
      setLocationError('Could not open Google Maps on this phone.');
    }
  }

  async function onSubmit() {
    if (!token || !detail?.meter || !tariffs) return;
    if (missedBlocked) {
      setFormError(`Missed readings for ${missedMonths.map(shortCycleLabel).join(', ')}. A new reading cannot be added.`);
      return;
    }
    if (blockReason) {
      setFormError(blockReason);
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      const gps = await getPhoneCoordsOptional();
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
          readingDate,
          meterCondition: condition,
          readingAccuracy: accuracy,
          walletBalance: detail.customer.wallet_balance,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
          ...(gps
            ? {
                gpsLatitude: gps.latitude,
                gpsLongitude: gps.longitude,
              }
            : {}),
        },
        tariffs,
      );
      const issuedAtLabel = formatColomboDateTime();
      await saveIssuedBill({
        customerId: detail.customer.id,
        readingDate,
        issuedAt: issuedAtLabel,
        billNumber: issued.billNumber,
        previousReading: issued.previousReading,
        currentReading: issued.currentReading,
        consumption: issued.consumption,
        waterCharges: issued.waterCharges,
        fixedCharge: issued.fixedCharge,
        otherCharges: issued.otherCharges,
        total: issued.total,
        walletApplied: issued.walletApplied,
        amountDue: issued.amountDue,
        paymentReceiptNumber: issued.paymentReceiptNumber,
        outstanding: receiptOutstanding(
          outstanding?.totalOutstanding,
          issued.remainingWallet ?? detail.customer.wallet_balance,
        ),
        dueDate: issued.dueDate,
        lines: issued.lines,
        readerName: user?.name,
        readerPhone: user?.phone,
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
      } else {
        setDetail({
          ...detail,
          customer: {
            ...detail.customer,
            ...(issued.remainingWallet != null ? { wallet_balance: issued.remainingWallet } : {}),
          },
          meter: detail.meter
            ? { ...detail.meter, current_reading: issued.currentReading.toFixed(2) }
            : detail.meter,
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

  const pinCoords = detail.meter ? navigateCoords(meterLocation, detail.meter) : null;
  const meterPinned = pinCoords != null;
  const walletBalance = parseWalletBalance(detail.customer.wallet_balance) ?? 0;
  const billsOutstanding = outstanding?.totalOutstanding ?? 0;
  const netOutstanding = Math.round((billsOutstanding - walletBalance) * 100) / 100;
  const showOutstanding = outstanding != null || walletBalance > 0;
  const isCredit = netOutstanding < 0;
  const disconnected = isDisconnectedCustomer(detail.customer);

  return (
    <>
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
      <ConnectionStrip />
      <View style={[materialCard, styles.identity, disconnected && styles.identityDisconnected]}>
        <View style={styles.identityTop}>
          <ProfileAvatar
            uri={detail.customer.profile_photo_url}
            name={detail.customer.name}
            size={64}
            accessibilityLabel={`${detail.customer.name} photo`}
          />
          <View style={styles.identityCopy}>
            <Text style={[styles.name, disconnected && styles.nameDisconnected]}>{detail.customer.name}</Text>
            <Text style={[styles.account, disconnected && styles.nameDisconnected]}>{detail.customer.connection_number}</Text>
          </View>
        </View>
        <Text style={styles.address}>{detail.customer.address}</Text>
        {detail.customer.phone ? <Text style={styles.meta}>{detail.customer.phone}</Text> : null}
        {disconnected ? (
          <View style={styles.disconnectedPill}>
            <Text style={styles.disconnectedText}>Disconnected</Text>
          </View>
        ) : null}
        {detail.customer.customer_type ? (
          <View style={styles.typePill}>
            <Text style={styles.typeText}>{detail.customer.customer_type}</Text>
          </View>
        ) : null}
        {showOutstanding ? (
          <View style={[styles.outstandingBox, isCredit ? styles.creditBox : null]}>
            <Text style={[styles.outstandingLabel, isCredit ? styles.creditLabel : null]}>Current outstanding</Text>
            <Text style={[styles.outstandingValue, isCredit ? styles.creditValue : null]}>
              {formatLkr(netOutstanding)}
            </Text>
            {outstanding && outstanding.overdueAmount > 0 ? (
              <Text style={styles.overdue}>Overdue {formatLkr(outstanding.overdueAmount)}</Text>
            ) : null}
            {outstanding && outstanding.unpaidBills > 0 ? (
              <Text style={styles.meta}>
                {outstanding.unpaidBills} unpaid bill{outstanding.unpaidBills === 1 ? '' : 's'}
                {outstanding.amountDue !== outstanding.totalOutstanding
                  ? ` · cash due ${formatLkr(outstanding.amountDue)}`
                  : ''}
              </Text>
            ) : isCredit ? (
              <Text style={styles.meta}>Wallet credit</Text>
            ) : outstanding ? (
              <Text style={styles.meta}>No unpaid bills</Text>
            ) : null}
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

      {detail.meter && missedBlocked ? (
        <View style={[materialCard, styles.card, styles.blockedCard]}>
          <Text style={styles.blockedTitle}>
            Missed {missedMonths.length === 1 ? 'reading' : `${missedMonths.length} readings`} · cannot add a reading
          </Text>
          <Text style={styles.blockedText}>
            No reading was taken for {missedMonths.map(shortCycleLabel).join(', ')}. A reading for {cycleLabel(currentCycle())} cannot be
            added from this app. The office adds missed readings on the web. Then download the route again.
          </Text>
        </View>
      ) : detail.meter ? (
        <View style={[materialCard, styles.card]}>
          <Text style={styles.section}>New reading · {readingDate}</Text>
          <Field
            label="Meter reading"
            // phone-pad → tel on web (mobile number pad); number-pad on native
            keyboardType={Platform.OS === 'web' ? 'phone-pad' : 'number-pad'}
            inputMode="numeric"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            textContentType="none"
            importantForAutofill="no"
            maxLength={5}
            value={reading}
            onChangeText={(value) => setReading(numericReading(value))}
          />
          {previewSlip ? <ReceiptSlip slip={previewSlip} /> : null}
          {!tariffs ? <Text style={styles.offline}>Connect once so the tariff can be saved for offline bills.</Text> : null}
          <ErrorText message={formError} />
          <PrimaryButton label={submitting ? 'Issuing…' : 'Issue bill'} disabled={submitting || !tariffs || storedCycles == null} onPress={onSubmit} />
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

      <Text style={styles.section}>Previous readings</Text>
      {previousReadings.length === 0 ? <Text style={styles.meta}>No earlier readings.</Text> : null}
      {previousReadings.map((row) => {
        const slip = slipForPrevious(row);
        return (
          <IssuedBillRow
            key={row.key}
            reading={row.current}
            date={row.date}
            consumption={row.consumption}
            reader={row.reader}
            onReprint={slip ? () => openReprint(slip) : undefined}
          />
        );
      })}
      {previousReadings.length > 0 ? (
        <Text style={styles.meta}>Reprints of earlier readings use the current water rates.</Text>
      ) : null}

      {detail.meter ? (
        <View style={[materialCard, styles.card]}>
          <Text style={styles.cardLabel}>Meter location</Text>
          <View
            accessibilityRole="text"
            accessibilityLabel={meterPinned ? 'GPS pin available' : 'No GPS pin'}
            style={[styles.pinBadge, meterPinned ? styles.pinBadgeYes : styles.pinBadgeNo]}>
            <View style={[styles.pinDot, meterPinned ? styles.pinDotYes : styles.pinDotNo]} />
            <Text style={[styles.pinBadgeText, meterPinned ? styles.pinBadgeTextYes : styles.pinBadgeTextNo]}>
              {meterPinned ? 'GPS pin available' : 'No GPS pin'}
            </Text>
          </View>
          {meterPinned && pinCoords ? (
            <View style={styles.pinData}>
              <Text style={styles.pinDataLabel}>Latitude</Text>
              <Text style={styles.pinDataValue}>{pinCoords.latitude.toFixed(6)}</Text>
              <Text style={styles.pinDataLabel}>Longitude</Text>
              <Text style={styles.pinDataValue}>{pinCoords.longitude.toFixed(6)}</Text>
              <Text style={styles.meta}>{formatCoordPair(pinCoords)}</Text>
              {meterLocation?.location_notes ? (
                <Text style={styles.meta}>Note: {String(meterLocation.location_notes)}</Text>
              ) : null}
            </View>
          ) : (
            <Text style={styles.noPinCopy}>This meter has no GPS pin yet.</Text>
          )}
          <ErrorText message={locationError} />
          {meterPinned ? (
            <>
              <PrimaryButton label="Navigate" onPress={onNavigateToMeter} />
              <View style={styles.locationActions}>
                <Pressable
                  accessibilityRole="button"
                  disabled={locationBusy || usingSavedCopy}
                  onPress={onSaveMeterPin}
                  style={[styles.secondaryAction, (locationBusy || usingSavedCopy) && styles.actionDisabled]}>
                  <Text style={styles.secondaryActionText}>{locationBusy ? 'Updating…' : 'Update pin'}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={locationBusy || usingSavedCopy}
                  onPress={onClearMeterPin}
                  style={[styles.secondaryAction, (locationBusy || usingSavedCopy) && styles.actionDisabled]}>
                  <Text style={styles.clearPinText}>Remove pin</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <PrimaryButton
              label={locationBusy ? 'Saving…' : 'Save pin here'}
              disabled={locationBusy || usingSavedCopy}
              onPress={onSaveMeterPin}
            />
          )}
          {usingSavedCopy ? <Text style={styles.offline}>Go online to change the pin.</Text> : null}
        </View>
      ) : null}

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
    amountDue?: number;
  },
  extra: {
    preview: boolean;
    previousReading: number;
    currentReading: number;
    readingDate: string;
    billNumber?: string;
    paymentReceiptNumber?: string;
    dueDate?: string;
    issuedAt?: string;
    readerName?: string;
    readerPhone?: string | null;
    offlineNote?: string;
    outstanding?: number;
  },
): ReceiptSlipData {
  const periodCharges = moneyOrZero(price.total);
  const amountDue = slipAmountDue(periodCharges, extra.outstanding, price.amountDue, extra.preview);
  return {
    preview: extra.preview,
    billNumber: extra.billNumber,
    paymentReceiptNumber: extra.paymentReceiptNumber,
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
    periodCharges,
    total: amountDue,
    amountDue,
    outstanding: extra.outstanding,
    dueDate: extra.dueDate,
    lines: price.lines,
    readerName: extra.readerName,
    readerPhone: extra.readerPhone,
    offlineNote: extra.offlineNote,
  };
}

function slipForSaved(bill: SavedBill): ReceiptSlipData {
  const periodCharges = moneyOrZero(bill.total);
  const amountDue = slipAmountDue(periodCharges, bill.outstanding, bill.amountDue, false);
  return {
    preview: false,
    billNumber: bill.billNumber,
    paymentReceiptNumber: bill.paymentReceiptNumber,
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
    periodCharges,
    total: amountDue,
    amountDue,
    outstanding: bill.outstanding,
    dueDate: bill.dueDate,
    lines: bill.lines,
    readerName: bill.readerName,
    readerPhone: bill.readerPhone,
    offlineNote: bill.offline ? 'Saved on this phone. Sent when online.' : undefined,
  };
}

/**
 * Amount due may be minus when wallet credit remains after this bill.
 * Preview uses month bill + outstanding (signed). Issued uses server cash due, or minus outstanding if credit left.
 */
function slipAmountDue(
  periodCharges: number,
  outstanding: number | undefined,
  issuedAmountDue: number | null | undefined,
  preview: boolean,
) {
  const arrears = moneyOrZero(outstanding);
  const net = moneyOrZero(periodCharges + arrears);
  if (preview) return net;
  if (issuedAmountDue != null && Number.isFinite(Number(issuedAmountDue))) {
    const cash = moneyOrZero(issuedAmountDue);
    if (cash > 0) return cash;
    if (arrears < 0) return moneyOrZero(arrears);
    return 0;
  }
  return net;
}

/** Bills owed minus wallet; negative = credit. Always set when either side has a value. */
function receiptOutstanding(
  billsOutstanding: number | null | undefined,
  walletBalance: number | string | null | undefined,
): number | undefined {
  const hasBills = billsOutstanding != null && Number.isFinite(Number(billsOutstanding));
  const wallet = parseWalletBalance(walletBalance);
  if (!hasBills && (wallet == null || wallet <= 0)) return undefined;
  return moneyOrZero((hasBills ? Number(billsOutstanding) : 0) - (wallet ?? 0));
}

function moneyOrZero(value: number | string | null | undefined) {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
}

function parseCoord(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(n)) return null;
  return n;
}

function savedCoords(location: MeterLocation | null): PhoneCoords | null {
  if (!location || location.has_location === false) return null;
  const latitude = parseCoord(location.latitude);
  const longitude = parseCoord(location.longitude);
  if (latitude == null || longitude == null) return null;
  return { latitude, longitude };
}

function meterRecordCoords(meter: { gps_latitude?: string | null; gps_longitude?: string | null } | null): PhoneCoords | null {
  if (!meter) return null;
  const latitude = parseCoord(meter.gps_latitude);
  const longitude = parseCoord(meter.gps_longitude);
  if (latitude == null || longitude == null) return null;
  return { latitude, longitude };
}

function navigateCoords(
  location: MeterLocation | null,
  meter: { gps_latitude?: string | null; gps_longitude?: string | null } | null,
): PhoneCoords | null {
  return savedCoords(location) ?? meterRecordCoords(meter);
}

function outstandingFromPayments(payments: CustomerPaymentBills): Omit<CustomerOutstanding, 'updatedAt'> {
  const summary = payments.summary ?? {};
  const money = (value: string | number | null | undefined) => {
    const amount = Number(value ?? 0);
    return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
  };
  return {
    totalOutstanding: money(summary.total_outstanding),
    amountDue: money(summary.amount_due ?? summary.total_outstanding),
    overdueAmount: money(summary.overdue_amount),
    unpaidBills: payments.bills?.length ?? 0,
  };
}

function parseWalletBalance(value: string | number | null | undefined) {
  if (value == null || value === '') return null;
  const amount = Number(value);
  if (!Number.isFinite(amount)) return null;
  return Math.round(amount * 100) / 100;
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
  blockedCard: {
    backgroundColor: readerColors.dangerContainer,
  },
  blockedTitle: {
    color: readerColors.danger,
    fontSize: 16,
    fontWeight: '700',
  },
  blockedText: {
    color: readerColors.danger,
    marginTop: 6,
  },
  loader: {
    marginTop: 40,
  },
  content: {
    padding: 16,
  },
  identity: {
    padding: 16,
  },
  identityTop: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
  },
  identityCopy: {
    flex: 1,
  },
  name: {
    color: readerColors.text,
    fontSize: 24,
    fontWeight: '400',
  },
  nameDisconnected: {
    color: readerColors.danger,
  },
  identityDisconnected: {
    backgroundColor: readerColors.dangerContainer,
  },
  disconnectedPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  disconnectedText: {
    color: readerColors.danger,
    fontSize: 13,
    fontWeight: '700',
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
  outstandingBox: {
    backgroundColor: readerColors.warningContainer,
    borderRadius: 10,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  creditBox: {
    backgroundColor: readerColors.okContainer,
  },
  outstandingLabel: {
    color: readerColors.warning,
    fontSize: 12,
    fontWeight: '700',
  },
  creditLabel: {
    color: readerColors.ok,
  },
  outstandingValue: {
    color: readerColors.text,
    fontSize: 22,
    fontWeight: '600',
    marginTop: 2,
  },
  creditValue: {
    color: readerColors.ok,
  },
  overdue: {
    color: readerColors.danger,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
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
  pinBadge: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 999,
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pinBadgeYes: {
    backgroundColor: readerColors.okContainer,
  },
  pinBadgeNo: {
    backgroundColor: readerColors.warningContainer,
  },
  pinDot: {
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  pinDotYes: {
    backgroundColor: readerColors.ok,
  },
  pinDotNo: {
    backgroundColor: readerColors.warning,
  },
  pinBadgeText: {
    fontSize: 14,
    fontWeight: '700',
  },
  pinBadgeTextYes: {
    color: readerColors.ok,
  },
  pinBadgeTextNo: {
    color: readerColors.warning,
  },
  pinData: {
    backgroundColor: readerColors.surfaceContainer,
    borderRadius: 10,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pinDataLabel: {
    color: readerColors.muted,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  pinDataValue: {
    color: readerColors.text,
    fontSize: 18,
    fontWeight: '600',
  },
  noPinCopy: {
    color: readerColors.muted,
    fontSize: 14,
    marginBottom: 12,
  },
  locationActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  secondaryAction: {
    backgroundColor: readerColors.primaryContainer,
    borderRadius: 8,
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  secondaryActionText: {
    color: readerColors.onPrimaryContainer,
    fontWeight: '600',
  },
  clearPinText: {
    color: readerColors.danger,
    fontWeight: '600',
  },
  actionDisabled: {
    opacity: 0.45,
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
