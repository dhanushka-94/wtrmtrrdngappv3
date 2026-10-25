import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { CustomerDetail, MeterCondition, ReadingAccuracy, TodayRoute } from '@/api/types';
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
  price: PriceResult;
  status: 'pending' | 'synced' | 'failed';
  serverBillNumber?: string;
  error?: string;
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
  dueDate?: string;
  lines: PriceLine[];
  readerName?: string;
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
  details: Record<string, CustomerDetail>;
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
  details: {},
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
      details: parsed.details ?? {},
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
      if (detail.meter) listed.meter = detail.meter;
    }
  });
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
      status: listed.status,
      customer_type: listed.customer_type ?? '',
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
  });
}

export async function markReadingSynced(localId: string, serverBillNumber?: string) {
  await updateOfflineStore((store) => {
    const item = store.queue.find((reading) => reading.localId === localId);
    if (!item) return;
    item.status = 'synced';
    item.serverBillNumber = serverBillNumber;
    item.error = undefined;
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
