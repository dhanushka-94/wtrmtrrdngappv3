import { ApiError, apiRequest } from '@/api/client';
import { API_BASE_URL } from '@/api/config';
import type {
  BulkSyncResult,
  CreateBillResult,
  CustomerDetail,
  CustomerHistory,
  DivisionListItem,
  MissedReadingCustomer,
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

/** GET /divisions with every division (active and inactive). Names are sorted A to Z by the server. */
export function getDivisions(token: string) {
  return apiRequest<DivisionListItem[]>('/divisions?active=all', { token });
}

/** Every customer not read in a calendar month (pages through the list). Read-only. */
export async function getMissedReadingsMonth(token: string, month: string) {
  const customers: MissedReadingCustomer[] = [];
  let page = 1;
  let lastPage = 1;
  const perPage = 200;
  while (page <= lastPage) {
    const q = new URLSearchParams({
      month,
      page: String(page),
      per_page: String(perPage),
    });
    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}/meter-reading/missed-readings?${q}`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
    } catch {
      throw new ApiError('Cannot reach the AquaBill server. Check the connection and try again.', 0);
    }
    const payload = (await response.json().catch(() => null)) as {
      message?: string;
      data?: { customers?: MissedReadingCustomer[] };
      pagination?: { last_page?: number };
    } | null;
    if (!response.ok) {
      throw new ApiError(payload?.message ?? `Request failed (${response.status})`, response.status);
    }
    customers.push(...(payload?.data?.customers ?? []));
    lastPage = payload?.pagination?.last_page ?? page;
    page += 1;
  }
  return { month, customers };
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
