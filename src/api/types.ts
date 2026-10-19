export type UserRole = 'admin' | 'meter_reader' | 'supervisor' | string;

export type ReaderUser = {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone?: string | null;
  permissions?: Record<string, boolean>;
  last_login?: string | null;
};

export type LoginResult = {
  token: string;
  user: ReaderUser;
  expires_at: string;
};

export type Meter = {
  id: number;
  meter_number: string;
  type: string;
  current_reading: string;
  status: string;
  location_description?: string | null;
  gps_latitude?: string | null;
  gps_longitude?: string | null;
  installation_date?: string | null;
};

export type LastReading = {
  reading: string;
  date: string;
  reader: string;
};

export type RouteCustomer = {
  id: number;
  connection_number: string;
  name: string;
  address: string;
  phone: string | null;
  customer_type?: string;
  meter: Meter | null;
  last_reading: LastReading | null;
  status: string;
};

export type TodayRoute = {
  total_count: number;
  route_info: {
    area: string | null;
    route: string | null;
    date: string;
    reader: string;
  };
  customers: RouteCustomer[];
};

export type RecentReading = {
  id: number;
  reading: string;
  consumption: string;
  date: string;
  reader: string;
  condition: string;
  photo_available: boolean;
};

export type CustomerDetail = {
  customer: {
    id: number;
    connection_number: string;
    name: string;
    address: string;
    phone: string | null;
    email?: string | null;
    status: string;
    customer_type: string;
  };
  meter: Meter | null;
  recent_readings: RecentReading[];
};

export type MeterCondition = 'good' | 'damaged' | 'broken' | 'needs_repair';
export type ReadingAccuracy = 'actual' | 'estimated';

export type SubmitReadingBody = {
  customer_id: number;
  meter_id: number;
  current_reading: number;
  reading_date: string;
  notes?: string;
  meter_condition: MeterCondition;
  reading_accuracy: ReadingAccuracy;
};

export type ServerBill = {
  id?: number;
  bill_number?: string;
  water_charges?: string | number;
  fixed_charges?: string | number;
  service_charges?: string | number;
  taxes?: string | number;
  adjustments?: string | number;
  other_charges?: string | number;
  total?: string | number;
  balance?: string | number;
  due_date?: string;
  status?: string;
};

export type SubmitReadingResult = {
  reading_id: number;
  meter: {
    previous_reading: string | number;
    current_reading: string | number;
    consumption: string | number;
  };
  bill?: ServerBill | null;
  receipt_data?: {
    receipt_number?: string;
    charges?: ServerBill;
  } | null;
};

export type BulkSyncResult = {
  summary: {
    total: number;
    successful: number;
    failed: number;
  };
  results: Array<{
    index: number;
    status: string;
    data?: {
      reading_id?: number;
      bill?: ServerBill;
    };
    error?: string | { message?: string };
  }>;
};

export type CreateBillResult = {
  reading_id: number;
  bill: ServerBill;
  receipt_data?: {
    receipt_number?: string;
    charges?: ServerBill;
  } | null;
};
