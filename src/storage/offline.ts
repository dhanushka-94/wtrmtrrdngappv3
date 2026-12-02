import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { CustomerDetail, DivisionListItem, MeterCondition, MissedMonthReport, ReadingAccuracy, TodayRoute } from '@/api/types';
import type { PriceLine, PriceResult, TariffTable } from '@/lib/tariff';

const FILE_NAME = 'aquabill-offline.json';
const WEB_KEY = 'aquabill.offline';
const QUEUE_LIMIT = 1000;

export type QueuedReading = {
  localId: string;
  customerId: number;
  meterId: number;
  currentReading: number;
  readingDate: string;
  offlineTimestamp: string;
  notes?: string;
  meterCondition: MeterCondition;
  readingAccuracy: ReadingAccuracy;
  customerName: string;
  connectionNumber: string;
  meterNumber: string;
  customerType: string;
  previousReading: number;
  /** Wallet balance on the phone when the reading was issued (before this bill). */
  walletBalance?: number;
  walletApplied?: number;
  amountDue?: number;
  price: PriceResult;
  status: 'pending' | 'synced' | 'failed';
  serverBillNumber?: string;
  paymentReceiptNumber?: string;
  error?: string;
};

export type CustomerOutstanding = {
  totalOutstanding: number;
  amountDue: number;
  overdueAmount: number;
  unpaidBills: number;
  updatedAt: string;
};

export type SavedBill = {
  customerId: number;
  readingDate: string;
  issuedAt: string;
  billNumber?: string;
  previousReading: number;
  currentReading: number;
  consumption: number;
  waterCharges: number;
  fixedCharge?: number;
  otherCharges: number;
  total: number;
  walletApplied?: number;
  amountDue?: number;
  paymentReceiptNumber?: string;
  outstanding?: number;
  dueDate?: string;
  lines: PriceLine[];
  readerName?: string;
  readerPhone?: string | null;
  offline: boolean;
  customerName: string;
  connectionNumber: string;
  address: string;
  phone?: string | null;
  meterNumber: string;
  customerType: string;
};

export type PhoneActivity = {
  routeUpdatedAt: string | null;
  readingsUploadedAt: string | null;
};

type OfflineStore = {
  tariffs: TariffTable | null;
  route: TodayRoute | null;
  /** Last list from GET /divisions, used for the division selector when offline. */
  divisions: DivisionListItem[];
  /** Previous finished month's missed-readings list from the server. */
  missedMonth: MissedMonthReport | null;
  details: Record<string, CustomerDetail>;
  outstanding: Record<string, CustomerOutstanding>;
  queue: QueuedReading[];
  bills: SavedBill[];
  activity: PhoneActivity;
};

const emptyActivity = (): PhoneActivity => ({
  routeUpdatedAt: null,
  readingsUploadedAt: null,
});

const emptyStore = (): OfflineStore => ({
  tariffs: null,
  route: null,
  divisions: [],
  missedMonth: null,
  details: {},
  outstanding: {},
  queue: [],
  bills: [],
  activity: emptyActivity(),
});

let writeChain: Promise<unknown> = Promise.resolve();

export async function loadOfflineStore() {
  const raw = await readText();
  if (!raw) return emptyStore();
  try {
    const parsed = JSON.parse(raw) as Partial<OfflineStore>;
    return {
      tariffs: parsed.tariffs ?? null,
      route: parsed.route ?? null,
      divisions: Array.isArray(parsed.divisions) ? parsed.divisions : [],
      missedMonth:
        parsed.missedMonth &&
        typeof parsed.missedMonth.month === 'string' &&
        Array.isArray(parsed.missedMonth.customerIds)
          ? {
              month: parsed.missedMonth.month,
              customerIds: parsed.missedMonth.customerIds.map(Number).filter((id): id is number => Number.isFinite(id)),
            }
          : null,
      details: parsed.details ?? {},
      outstanding: parsed.outstanding ?? {},
      queue: parsed.queue ?? [],
      bills: parsed.bills ?? [],
      activity: {
        routeUpdatedAt: parsed.activity?.routeUpdatedAt ?? null,
        readingsUploadedAt: parsed.activity?.readingsUploadedAt ?? null,
      },
    };
  } catch {
    return emptyStore();
  }
}

export function updateOfflineStore(change: (store: OfflineStore) => void) {
  const run = writeChain.then(async () => {
    const store = await loadOfflineStore();
    change(store);
    await writeText(JSON.stringify(store));
    return store;
  });
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function saveTariffs(tariffs: TariffTable) {
  await updateOfflineStore((store) => {
    store.tariffs = tariffs;
  });
}

export async function saveDivisions(divisions: DivisionListItem[]) {
  await updateOfflineStore((store) => {
    store.divisions = divisions;
  });
}

export async function saveMissedMonth(report: MissedMonthReport) {
  await updateOfflineStore((store) => {
    store.missedMonth = report;
  });
}

export async function saveRoute(route: TodayRoute) {
  const updatedAt = new Date().toISOString();
  await updateOfflineStore((store) => {
    store.route = route;
    reapplyUnsyncedReadings(store);
    store.activity.routeUpdatedAt = updatedAt;
  });
  return updatedAt;
}

export async function markReadingsUploaded() {
  const uploadedAt = new Date().toISOString();
  await updateOfflineStore((store) => {
    store.activity.readingsUploadedAt = uploadedAt;
  });
  return uploadedAt;
}

export async function saveCustomerDetail(detail: CustomerDetail) {
  await updateOfflineStore((store) => {
    store.details[String(detail.customer.id)] = detail;
    const listed = store.route?.customers.find((customer) => customer.id === detail.customer.id);
    if (listed) {
      listed.customer_type = detail.customer.customer_type;
      listed.profile_photo_url = detail.customer.profile_photo_url ?? null;
      listed.wallet_balance = detail.customer.wallet_balance ?? null;
      listed.status = detail.customer.status;
      listed.billing_status = detail.customer.billing_status ?? listed.billing_status ?? null;
      listed.connection_status = detail.customer.connection_status ?? listed.connection_status ?? null;
      listed.is_disconnected = detail.customer.is_disconnected ?? listed.is_disconnected ?? null;
      if (detail.meter) listed.meter = detail.meter;
    }
  });
}

export async function saveCustomerOutstanding(customerId: number, outstanding: Omit<CustomerOutstanding, 'updatedAt'>) {
  const updatedAt = new Date().toISOString();
  await updateOfflineStore((store) => {
    store.outstanding[String(customerId)] = { ...outstanding, updatedAt };
  });
  return { ...outstanding, updatedAt };
}

export async function cachedOutstanding(customerId: number): Promise<CustomerOutstanding | null> {
  const store = await loadOfflineStore();
  return store.outstanding[String(customerId)] ?? null;
}

export async function cachedCustomer(customerId: number): Promise<CustomerDetail | null> {
  const store = await loadOfflineStore();
  const saved = store.details[String(customerId)];
  if (saved) return saved;
  const listed = store.route?.customers.find((customer) => customer.id === customerId);
  if (!listed) return null;
  return {
    customer: {
      id: listed.id,
      connection_number: listed.connection_number,
      name: listed.name,
      address: listed.address,
      phone: listed.phone,
      profile_photo_url: listed.profile_photo_url ?? null,
      status: listed.status,
      billing_status: listed.billing_status ?? null,
      connection_status: listed.connection_status ?? null,
      is_disconnected: listed.is_disconnected ?? null,
      customer_type: listed.customer_type ?? '',
      wallet_balance: listed.wallet_balance ?? null,
    },
    meter: listed.meter,
    recent_readings: [],
  };
}

export async function enqueueReading(reading: QueuedReading) {
  await updateOfflineStore((store) => {
    const duplicate = store.queue.some(
      (item) => item.meterId === reading.meterId && item.readingDate === reading.readingDate && item.status !== 'synced',
    );
    if (duplicate) return;
    store.queue = [reading, ...store.queue].slice(0, QUEUE_LIMIT);
    applyReadingToCache(store, reading);
    if (reading.walletApplied && reading.walletApplied > 0) {
      const before = Number(reading.walletBalance ?? 0);
      const remaining = Number.isFinite(before) ? Math.max(0, Math.round((before - reading.walletApplied) * 100) / 100) : 0;
      setWalletOnStore(store, reading.customerId, remaining);
    }
  });
}

export async function markReadingSynced(
  localId: string,
  options?: {
    serverBillNumber?: string;
    paymentReceiptNumber?: string;
    walletApplied?: number;
    amountDue?: number;
    remainingWallet?: number;
  },
) {
  await updateOfflineStore((store) => {
    const item = store.queue.find((reading) => reading.localId === localId);
    if (!item) return;
    item.status = 'synced';
    if (options?.serverBillNumber) item.serverBillNumber = options.serverBillNumber;
    if (options?.paymentReceiptNumber) item.paymentReceiptNumber = options.paymentReceiptNumber;
    if (options?.walletApplied != null) item.walletApplied = options.walletApplied;
    if (options?.amountDue != null) item.amountDue = options.amountDue;
    item.error = undefined;
    if (options?.remainingWallet != null) {
      setWalletOnStore(store, item.customerId, options.remainingWallet);
    }
    const bill = store.bills.find(
      (saved) =>
        saved.customerId === item.customerId &&
        saved.readingDate === item.readingDate &&
        saved.currentReading === item.currentReading,
    );
    if (bill) {
      if (options?.serverBillNumber) bill.billNumber = options.serverBillNumber;
      if (options?.paymentReceiptNumber) bill.paymentReceiptNumber = options.paymentReceiptNumber;
      if (options?.walletApplied != null) bill.walletApplied = options.walletApplied;
      if (options?.amountDue != null) bill.amountDue = options.amountDue;
      bill.offline = false;
    }
  });
}

/** Keep the route/detail wallet balance in sync after issue or upload. */
export async function setCustomerWalletBalance(customerId: number, walletBalance: number) {
  await updateOfflineStore((store) => {
    setWalletOnStore(store, customerId, walletBalance);
  });
}

export async function markReadingFailed(localId: string, error: string) {
  await updateOfflineStore((store) => {
    const item = store.queue.find((reading) => reading.localId === localId);
    if (!item) return;
    item.status = 'failed';
    item.error = error;
  });
}

export async function saveIssuedBill(bill: SavedBill) {
  await updateOfflineStore((store) => {
    const same = (item: SavedBill) =>
      item.customerId === bill.customerId && item.readingDate === bill.readingDate && item.currentReading === bill.currentReading;
    store.bills = [bill, ...store.bills.filter((item) => !same(item))].slice(0, 500);
  });
}

export async function issuedBillsFor(customerId: number) {
  const store = await loadOfflineStore();
  return store.bills.filter((item) => item.customerId === customerId);
}

export function pendingReadings(store: OfflineStore) {
  return store.queue.filter((item) => item.status !== 'synced');
}

function applyReadingToCache(store: OfflineStore, reading: QueuedReading) {
  raiseMeterReading(store.route?.customers.find((customer) => customer.id === reading.customerId)?.meter, reading.currentReading);
  raiseMeterReading(store.details[String(reading.customerId)]?.meter, reading.currentReading);
}

function setWalletOnStore(store: OfflineStore, customerId: number, walletBalance: number) {
  const amount = Number.isFinite(walletBalance) ? Math.max(0, Math.round(walletBalance * 100) / 100) : 0;
  const listed = store.route?.customers.find((customer) => customer.id === customerId);
  if (listed) listed.wallet_balance = amount;
  const detail = store.details[String(customerId)];
  if (detail) detail.customer.wallet_balance = amount;
}

function reapplyUnsyncedReadings(store: OfflineStore) {
  for (const reading of store.queue) {
    if (reading.status === 'synced') continue;
    applyReadingToCache(store, reading);
  }
}

function raiseMeterReading(meter: { current_reading: string } | null | undefined, reading: number) {
  if (!meter) return;
  const current = Number(meter.current_reading);
  if (!Number.isFinite(current) || reading > current) {
    meter.current_reading = reading.toFixed(2);
  }
}

async function readText() {
  if (Platform.OS === 'web') return globalThis.localStorage?.getItem(WEB_KEY) ?? null;
  const file = new File(Paths.document, FILE_NAME);
  if (!file.exists) return null;
  return file.text();
}

async function writeText(value: string) {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(WEB_KEY, value);
    return;
  }
  const file = new File(Paths.document, FILE_NAME);
  if (!file.exists) file.create();
  await file.write(value);
}
