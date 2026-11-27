import { apiRequest } from '@/api/client';
import type {
  BulkSyncResult,
  CreateBillResult,
  CustomerDetail,
  CustomerHistory,
  MeterLocation,
  QrScanResult,
  SubmitReadingBody,
  SubmitReadingResult,
  TodayRoute,
} from '@/api/types';
import type { TariffTable } from '@/lib/tariff';

export function getTodayRoute(
  token: string,
  onDownloadProgress?: (ratio: number) => void,
  options?: { unrestricted?: boolean },
) {
  const path = options?.unrestricted ? '/meter-reading/route/today?unrestricted=1' : '/meter-reading/route/today';
  return apiRequest<TodayRoute>(path, { token, onDownloadProgress });
}

export function getCustomer(token: string, customerId: number) {
  return apiRequest<CustomerDetail>(`/meter-reading/customers/${customerId}`, { token });
}

export function getCustomerHistory(token: string, customerId: number) {
  return apiRequest<CustomerHistory>(`/meter-reading/customers/${customerId}/history`, { token });
}

export function getMeterLocation(token: string, meterId: number) {
  return apiRequest<MeterLocation>(`/meter-reading/meters/${meterId}/location`, { token });
}

export function updateMeterLocation(
  token: string,
  meterId: number,
  body: {
    latitude: number | null;
    longitude: number | null;
    location_notes?: string;
  },
) {
  return apiRequest<MeterLocation>(`/meter-reading/meters/${meterId}/location`, {
    method: 'PUT',
    token,
    body,
  });
}

export function getRates(token: string) {
  return apiRequest<TariffTable>('/meter-reading/rates', { token });
}

export function submitReading(token: string, body: SubmitReadingBody) {
  return apiRequest<SubmitReadingResult>('/meter-reading/submit', {
    method: 'POST',
    token,
    body,
  });
}

export function createBill(token: string, readingId: number) {
  return apiRequest<CreateBillResult>('/meter-reading/bills', {
    method: 'POST',
    token,
    body: { reading_id: readingId },
  });
}

export function scanMeterQr(token: string, qrData: string) {
  return apiRequest<QrScanResult>('/meter-reading/qr-code/scan', {
    method: 'POST',
    token,
    body: { qr_data: qrData },
  });
}

export function bulkSyncReadings(
  token: string,
  readings: Array<{
    customer_id: number;
    meter_id: number;
    current_reading: number;
    reading_date: string;
    offline_timestamp: string;
  }>,
  onUploadProgress?: (ratio: number) => void,
) {
  return apiRequest<BulkSyncResult>('/meter-reading/bulk-sync', {
    method: 'POST',
    token,
    body: { readings },
    onUploadProgress,
  });
}
