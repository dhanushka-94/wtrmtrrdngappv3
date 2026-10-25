import { ApiError, isOfflineError } from '@/api/client';
import { bulkSyncReadings, createBill, getRates, submitReading } from '@/api/readings';
import type { MeterCondition, ReadingAccuracy, ServerBill, SubmitReadingResult } from '@/api/types';
import { colomboTimestamp, todayInColombo } from '@/lib/format';
import { consumptionBetween, priceConsumption, type PriceResult, type TariffTable } from '@/lib/tariff';
import {
  enqueueReading,
  loadOfflineStore,
  markReadingFailed,
  markReadingSynced,
  pendingReadings,
  saveTariffs,
  type QueuedReading,
} from '@/storage/offline';

export type IssuedReceipt = {
  source: 'server' | 'phone';
  billNumber?: string;
  previousReading: number;
  currentReading: number;
  consumption: number;
  waterCharges: number;
  fixedCharge: number;
  otherCharges: number;
  total: number;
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
  notes?: string;
  meterCondition: MeterCondition;
  readingAccuracy: ReadingAccuracy;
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
    let billNumber = row.data?.bill?.bill_number;
    if (readingId && !billNumber) {
      try {
        const created = await createBill(token, readingId);
        billNumber = created.bill.bill_number;
      } catch (error) {
        if (!isOfflineError(error)) {
          failed += 1;
          finished += 1;
          onProgress?.(40 + Math.round((finished / waiting.length) * 60));
          await markReadingFailed(item.localId, error instanceof ApiError ? error.message : 'The bill was not created.');
          continue;
        }
      }
    }
    synced += 1;
    finished += 1;
    onProgress?.(40 + Math.round((finished / waiting.length) * 60));
    await markReadingSynced(item.localId, billNumber);
  }

  onProgress?.(100);
  const pending = pendingReadings(await loadOfflineStore()).length;
  return { synced, failed, pending };
}

export async function issueReading(input: IssueInput, tariffs: TariffTable): Promise<IssuedReceipt> {
  const readingDate = todayInColombo();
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
    const saved = await submitReading(input.token, {
      customer_id: input.customerId,
      meter_id: input.meterId,
      current_reading: input.currentReading,
      reading_date: readingDate,
      meter_condition: input.meterCondition,
      reading_accuracy: input.readingAccuracy,
      ...(input.notes ? { notes: input.notes } : {}),
    });
    return receiptFromServer(saved, price, input.previousReading, input.currentReading);
  } catch (error) {
    if (!isOfflineError(error)) throw error;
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
      price,
      status: 'pending',
    };
    await enqueueReading(queued);
    return receiptFromQueue(queued);
  }
}

function receiptFromServer(saved: SubmitReadingResult, local: PriceResult, previousReading: number, currentReading: number): IssuedReceipt {
  const bill = saved.bill ?? saved.receipt_data?.charges;
  return {
    source: 'server',
    billNumber: bill?.bill_number ?? saved.receipt_data?.receipt_number,
    previousReading: numberOr(saved.meter.previous_reading, previousReading),
    currentReading: numberOr(saved.meter.current_reading, currentReading),
    consumption: numberOr(saved.meter.consumption, local.consumption),
    waterCharges: numberOr(bill?.water_charges, local.waterCharges),
    fixedCharge: numberOr(bill?.fixed_charges, local.fixedCharge),
    otherCharges: otherChargesFromBill(bill, local),
    total: numberOr(bill?.total, local.total),
    currency: local.currency,
    dueDate: bill?.due_date,
    status: bill?.status ?? 'Saved',
    lines: local.lines,
  };
}

function receiptFromQueue(item: QueuedReading): IssuedReceipt {
  return {
    source: 'phone',
    billNumber: item.serverBillNumber,
    previousReading: item.previousReading,
    currentReading: item.currentReading,
    consumption: item.price.consumption,
    waterCharges: item.price.waterCharges,
    fixedCharge: item.price.fixedCharge,
    otherCharges: item.price.otherCharges,
    total: item.price.total,
    currency: item.price.currency,
    status: item.status === 'failed' ? 'Needs another sync' : 'Saved on this phone',
    lines: item.price.lines,
  };
}

function otherChargesFromBill(bill: ServerBill | null | undefined, local: PriceResult) {
  if (bill?.other_charges == null) return local.otherCharges;
  const other = Number(bill.other_charges);
  if (!Number.isFinite(other)) return local.otherCharges;
  if (bill.fixed_charges != null) return other;
  const fixed = local.fixedCharge;
  return other >= fixed ? Math.round((other - fixed) * 100) / 100 : other;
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
