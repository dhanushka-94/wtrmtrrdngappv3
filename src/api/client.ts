import { API_BASE_URL } from '@/api/config';
import { noteMaintenanceResponse } from '@/lib/maintenance';

type ErrorBody = {
  message?: string;
  errors?: Record<string, string[]>;
  mobile_app_maintenance?: boolean;
  data?: { mobile_app_maintenance?: boolean };
};

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string[]>;

  constructor(message: string, status: number, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT';
  token?: string | null;
  body?: unknown;
  onDownloadProgress?: (ratio: number) => void;
  onUploadProgress?: (ratio: number) => void;
};

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (options.onDownloadProgress || options.onUploadProgress) {
    return xhrRequest<T>(path, options);
  }

  const headers = requestHeaders(options);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the AquaBill server. Check the connection and try again.', 0);
  }

  const payload = (await response.json().catch(() => null)) as (ErrorBody & { data?: T }) | null;
  return readPayload<T>(payload, response.ok, response.status);
}

function xhrRequest<T>(path: string, options: RequestOptions) {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(options.method ?? 'GET', `${API_BASE_URL}${path}`);
    const headers = requestHeaders(options);
    for (const [name, value] of Object.entries(headers)) {
      xhr.setRequestHeader(name, value);
    }
    xhr.onprogress = (event) => {
      if (event.lengthComputable && options.onDownloadProgress) {
        options.onDownloadProgress(event.loaded / event.total);
      }
    };
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && options.onUploadProgress) {
        options.onUploadProgress(event.loaded / event.total);
      }
    };
    xhr.onerror = () => {
      reject(new ApiError('Cannot reach the AquaBill server. Check the connection and try again.', 0));
    };
    xhr.onload = () => {
      const payload = parseJson(xhr.responseText) as (ErrorBody & { data?: T }) | null;
      try {
        resolve(readPayload<T>(payload, xhr.status >= 200 && xhr.status < 300, xhr.status));
      } catch (error) {
        reject(error);
      }
    };
    xhr.send(options.body !== undefined ? JSON.stringify(options.body) : null);
  });
}

function requestHeaders(options: RequestOptions) {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  return headers;
}

/** Health and app info return their fields at the top level, not under data. */
export async function apiRequestPublic<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { headers: { Accept: 'application/json' } });
  } catch {
    throw new ApiError('Cannot reach the AquaBill server. Check the connection and try again.', 0);
  }
  const payload = (await response.json().catch(() => null)) as (ErrorBody & { data?: T }) | null;
  if (!response.ok) {
    noteMaintenanceResponse(response.status, payload);
    throw new ApiError(payload?.message ?? `Request failed (${response.status})`, response.status, payload?.errors);
  }
  if (payload && typeof payload === 'object' && 'data' in payload && payload.data !== undefined) {
    return payload.data;
  }
  return payload as T;
}

function readPayload<T>(payload: (ErrorBody & { data?: T }) | null, ok: boolean, status: number) {
  if (!ok) {
    noteMaintenanceResponse(status, payload);
    const fieldMessage = firstFieldError(payload?.errors);
    throw new ApiError(fieldMessage ?? payload?.message ?? `Request failed (${status})`, status, payload?.errors);
  }
  return payload?.data as T;
}

function parseJson(value: string) {
  if (!value) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function firstFieldError(errors?: Record<string, string[]>): string | null {
  if (!errors) return null;
  for (const messages of Object.values(errors)) {
    if (messages[0]) return messages[0];
  }
  return null;
}

export function isOfflineError(error: unknown) {
  return error instanceof ApiError && error.status === 0;
}

export function isMaintenanceError(error: unknown) {
  return error instanceof ApiError && error.status === 503;
}
