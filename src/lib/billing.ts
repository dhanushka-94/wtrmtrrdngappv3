import { ApiError, isMaintenanceError, isOfflineError } from '@/api/client';
import { bulkSyncReadings, createBill, getRates, submitReading } from '@/api/readings';
import type { MeterCondition, ReadingAccuracy, ServerBill, SubmitReadingResult } from '@/api/types';
import { colomboTimestamp } from '@/lib/format';
import { isMaintenanceActive, maintenanceMessage } from '@/lib/maintenance';
import { consumptionBetween, priceConsumption, type PriceResult, type TariffTable } from '@/lib/tariff';
import {
  enqueueReading,
  loadOfflineStore,
  markReadingFailed,
  markReadingSynced,
  pendingReadings,
  saveTariffs,
  setCustomerWalletBalance,
  type QueuedReading,
} from '@/storage/offline';

export type IssuedReceipt = {
  source: 'server' | 'phone';
  billNumber?: string;
  paymentReceiptNumber?: string;
  previousReading: number;
  currentReading: number;
  consumption: number;
  waterCharges: number;
  fixedCharge: number;
  otherCharges: number;
  total: number;
  walletApplied?: number;
  amountDue?: number;
  /** Remaining customer wallet after this bill’s wallet apply. */
  remainingWallet?: number;
  currency: string;
  dueDate?: string;
  status: string;
  lines: PriceResult['lines'];
};

type IssueInput = {
  token: string;
  customerId: number;
  meterId: number;
  customerName: string;
  connectionNumber: string;
  meterNumber: string;
  customerType: string;
  previousReading: number;
  currentReading: number;
  /** YYYY-MM-DD. Today, or a date inside the earliest missed month (back-dated). */
  readingDate: string;
  notes?: string;
  meterCondition: MeterCondition;
  readingAccuracy: ReadingAccuracy;
  walletBalance?: number | string | null;
  gpsLatitude?: number;
  gpsLongitude?: number;
};

export async function refreshTariffs(token: string) {
  try {
    const tariffs = await getRates(token);
    await saveTariffs(tariffs);
    return tariffs;
  } catch (error) {
    if (isOfflineError(error)) return (await loadOfflineStore()).tariffs;
    throw error;
  }
}

export async function syncQueuedReadings(token: string, onProgress?: (percent: number) => void) {
  const store = await loadOfflineStore();
  const waiting = pendingReadings(store);
  if (waiting.length === 0) {
    onProgress?.(100);
    return { synced: 0, failed: 0, pending: 0 };
  }
  if (isMaintenanceActive()) {
    throw new ApiError(maintenanceMessage(), 503);
  }

  onProgress?.(5);
  let result;
  try {
    result = await bulkSyncReadings(
      token,
      waiting.map((item) => ({
        customer_id: item.customerId,
        meter_id: item.meterId,
        current_reading: item.currentReading,
        reading_date: item.readingDate,
        offline_timestamp: item.offlineTimestamp,
      })),
      (ratio) => onProgress?.(5 + Math.round(ratio * 35)),
    );
  } catch (error) {
    if (isOfflineError(error)) return { synced: 0, failed: 0, pending: waiting.length };
    throw error;
  }

  let synced = 0;
  let failed = 0;
  let finished = 0;
  for (const row of result.results ?? []) {
    const item = waiting[row.index];
    if (!item) continue;
    const readingId = row.data?.reading_id;
    const succeeded = Boolean(readingId) || /success|saved|ok/i.test(row.status);
    if (!succeeded) {
      failed += 1;
      finished += 1;
      onProgress?.(40 + Math.round((finished / waiting.length) * 60));
      await markReadingFailed(item.localId, syncErrorMessage(row.error));
      continue;
    }

    let bill = row.data?.bill ?? row.data?.receipt_data?.charges;
    let receiptData = row.data?.receipt_data;
    if (readingId && !bill?.bill_number) {
      try {
        const created = await createBill(token, readingId);
        bill = created.bill;
        receiptData = created.receipt_data ?? receiptData;
      } catch (error) {
        if (isMaintenanceError(error)) throw error;
        if (!isOfflineError(error)) {
          failed += 1;
          finished += 1;
          onProgress?.(40 + Math.round((finished / waiting.length) * 60));
          await markReadingFailed(item.localId, error instanceof ApiError ? error.message : 'The bill was not created.');
          continue;
        }
      }
    }

    const walletApplied =
      bill?.wallet_applied != null
        ? numberOr(bill.wallet_applied, item.walletApplied ?? 0)
        : item.walletApplied;
    const amountDue =
      bill?.amount_due != null ? numberOr(bill.amount_due, item.amountDue ?? item.price.total) : item.amountDue;
    const remainingWallet = remainingWalletFrom(
      row.data?.customer?.wallet_balance ?? bill?.wallet_balance,
      item.walletBalance,
      walletApplied,
    );
    const paymentReceiptNumber =
      receiptData?.payment?.receipt_number ??
      bill?.payment?.receipt_number ??
      (walletApplied && walletApplied > 0 ? receiptData?.receipt_number : undefined);

    synced += 1;
    finished += 1;
    onProgress?.(40 + Math.round((finished / waiting.length) * 60));
    await markReadingSynced(item.localId, {
      serverBillNumber: bill?.bill_number,
      paymentReceiptNumber,
      walletApplied,
      amountDue,
      remainingWallet,
    });
  }

  onProgress?.(100);
  const pending = pendingReadings(await loadOfflineStore()).length;
  return { synced, failed, pending };
}

export async function issueReading(input: IssueInput, tariffs: TariffTable): Promise<IssuedReceipt> {
  if (isMaintenanceActive()) {
    throw new ApiError(maintenanceMessage(), 503);
  }
  const readingDate = input.readingDate;
  const store = await loadOfflineStore();
  const existing = store.queue.find(
    (item) => item.meterId === input.meterId && item.readingDate === readingDate && item.status !== 'synced',
  );
  if (existing) return receiptFromQueue(existing);

  const consumption = consumptionBetween(input.currentReading, input.previousReading);
  const price = priceConsumption(tariffs, input.customerType, consumption);
  if (!price) {
    throw new ApiError(`No ${input.customerType || 'customer'} tariff is saved on this phone.`, 0);
  }

  try {
    const hasGps =
      input.gpsLatitude != null &&
      input.gpsLongitude != null &&
      Number.isFinite(input.gpsLatitude) &&
      Number.isFinite(input.gpsLongitude);
    const saved = await submitReading(input.token, {
      customer_id: input.customerId,
      meter_id: input.meterId,
      current_reading: input.currentReading,
      reading_date: readingDate,
      meter_condition: input.meterCondition,
      reading_accuracy: input.readingAccuracy,
      ...(input.notes ? { notes: input.notes } : {}),
      ...(hasGps
        ? {
            gps_latitude: input.gpsLatitude,
            gps_longitude: input.gpsLongitude,
          }
        : {}),
    });
    const receipt = receiptFromServer(saved, price, input);
    if (receipt.remainingWallet != null) {
      await setCustomerWalletBalance(input.customerId, receipt.remainingWallet);
    }
    return receipt;
  } catch (error) {
    if (isMaintenanceError(error) || !isOfflineError(error)) throw error;
    const share = walletShare(price.total, input.walletBalance);
    const queued: QueuedReading = {
      localId: `${input.meterId}-${readingDate}-${Date.now()}`,
      customerId: input.customerId,
      meterId: input.meterId,
      currentReading: input.currentReading,
      readingDate,
      offlineTimestamp: colomboTimestamp(),
      notes: input.notes,
      meterCondition: input.meterCondition,
      readingAccuracy: input.readingAccuracy,
      customerName: input.customerName,
      connectionNumber: input.connectionNumber,
      meterNumber: input.meterNumber,
      customerType: input.customerType,
      previousReading: input.previousReading,
      walletBalance: numericWallet(input.walletBalance),
      walletApplied: share.walletApplied,
      amountDue: share.amountDue,
      price,
      status: 'pending',
    };
    await enqueueReading(queued);
    return receiptFromQueue(queued);
  }
}

function receiptFromServer(saved: SubmitReadingResult, local: PriceResult, input: IssueInput): IssuedReceipt {
  const bill = saved.bill ?? saved.receipt_data?.charges;
  const total = numberOr(bill?.total, local.total);
  const share = walletShare(total, input.walletBalance);
  const walletApplied = bill?.wallet_applied != null ? numberOr(bill.wallet_applied, 0) : share.walletApplied;
  const amountDue =
    bill?.amount_due != null ? numberOr(bill.amount_due, total) : roundMoney(Math.max(0, total - walletApplied));
  const remainingWallet = remainingWalletFrom(
    saved.customer?.wallet_balance ?? bill?.wallet_balance,
    input.walletBalance,
    walletApplied,
  );
  const paymentReceiptNumber =
    saved.receipt_data?.payment?.receipt_number ??
    bill?.payment?.receipt_number ??
    (walletApplied > 0 ? saved.receipt_data?.receipt_number : undefined);
  return {
    source: 'server',
    billNumber: bill?.bill_number,
    paymentReceiptNumber,
    previousReading: numberOr(saved.meter.previous_reading, input.previousReading),
    currentReading: numberOr(saved.meter.current_reading, input.currentReading),
    consumption: numberOr(saved.meter.consumption, local.consumption),
    waterCharges: numberOr(bill?.water_charges, local.waterCharges),
    fixedCharge: numberOr(bill?.fixed_charges, local.fixedCharge),
    otherCharges: otherChargesFromBill(bill, local),
    total,
    walletApplied,
    amountDue,
    remainingWallet,
    currency: local.currency,
    dueDate: bill?.due_date,
    status: bill?.status ?? 'Saved',
    lines: local.lines,
  };
}

function receiptFromQueue(item: QueuedReading): IssuedReceipt {
  const share =
    item.walletApplied != null && item.amountDue != null
      ? { walletApplied: item.walletApplied, amountDue: item.amountDue }
      : item.walletBalance != null
        ? walletShare(item.price.total, item.walletBalance)
        : null;
  const remainingWallet =
    share && item.walletBalance != null
      ? roundMoney(Math.max(0, item.walletBalance - share.walletApplied))
      : undefined;
  return {
    source: 'phone',
    billNumber: item.serverBillNumber,
    paymentReceiptNumber: item.paymentReceiptNumber,
    previousReading: item.previousReading,
    currentReading: item.currentReading,
    consumption: item.price.consumption,
    waterCharges: item.price.waterCharges,
    fixedCharge: item.price.fixedCharge,
    otherCharges: item.price.otherCharges,
    total: item.price.total,
    walletApplied: share?.walletApplied,
    amountDue: share?.amountDue,
    remainingWallet,
    currency: item.price.currency,
    status: item.status === 'failed' ? 'Needs another sync' : 'Saved on this phone',
    lines: item.price.lines,
  };
}

/** Extras on the slip. The server now includes the fixed charge inside other_charges. */
function otherChargesFromBill(bill: ServerBill | null | undefined, local: PriceResult) {
  if (bill?.other_charges == null) return local.otherCharges;
  const other = Number(bill.other_charges);
  if (!Number.isFinite(other)) return local.otherCharges;
  const fixedSource = bill.fixed_charges != null ? Number(bill.fixed_charges) : local.fixedCharge;
  const fixed = Number.isFinite(fixedSource) ? fixedSource : 0;
  return other >= fixed ? roundMoney(other - fixed) : other;
}

/** Preview / offline: cash still due is bill total minus wallet credit used on this bill. */
export function walletShare(total: number, walletBalance: number | string | null | undefined) {
  const billTotal = roundMoney(Math.max(0, Number(total) || 0));
  const wallet = roundMoney(Math.max(0, Number(walletBalance) || 0));
  const walletApplied = roundMoney(Math.min(wallet, billTotal));
  return { walletApplied, amountDue: roundMoney(billTotal - walletApplied) };
}

function remainingWalletFrom(
  serverRemaining: string | number | null | undefined,
  walletBefore: number | string | null | undefined,
  walletApplied: number | undefined,
) {
  if (serverRemaining != null && serverRemaining !== '') {
    const amount = Number(serverRemaining);
    if (Number.isFinite(amount)) return roundMoney(Math.max(0, amount));
  }
  const before = Number(walletBefore);
  if (!Number.isFinite(before)) return undefined;
  return roundMoney(Math.max(0, before - (walletApplied ?? 0)));
}

function numericWallet(value: number | string | null | undefined) {
  const amount = Number(value);
  return Number.isFinite(amount) ? roundMoney(Math.max(0, amount)) : undefined;
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

function numberOr(value: ServerBill[keyof ServerBill] | string | number | undefined, fallback: number) {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : fallback;
}

function syncErrorMessage(error: QueuedReading['error'] | { message?: string } | undefined) {
  if (!error) return 'The server rejected this reading.';
  if (typeof error === 'string') return error;
  return error.message || 'The server rejected this reading.';
}
