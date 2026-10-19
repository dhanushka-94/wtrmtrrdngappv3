import { apiRequest } from '@/api/client';
import type { BulkSyncResult, CreateBillResult, CustomerDetail, SubmitReadingBody, SubmitReadingResult, TodayRoute } from '@/api/types';
import type { TariffTable } from '@/lib/tariff';

export function getTodayRoute(token: string, onDownloadProgress?: (ratio: number) => void) {
  return apiRequest<TodayRoute>('/meter-reading/route/today', { token, onDownloadProgress });
}

export function getCustomer(token: string, customerId: number) {
  return apiRequest<CustomerDetail>(`/meter-reading/customers/${customerId}`, { token });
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
