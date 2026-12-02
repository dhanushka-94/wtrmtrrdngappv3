export type UserRole = 'admin' | 'meter_reader' | 'supervisor' | string;

export type ReaderUser = {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone?: string | null;
  profile_photo_url?: string | null;
  permissions?: Record<string, boolean>;
  last_login?: string | null;
};

export type AppConfig = {
  mobile_app_maintenance?: boolean;
};

export type LoginResult = {
  token: string;
  user: ReaderUser;
  expires_at: string;
  app_config?: AppConfig;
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

/** Server rule per meter: months from the first reading up to last month with no reading (oldest first). */
export type ReadingStatus = {
  missed_months: string[];
  missed_count: number;
  must_enter_first: string | null;
  can_submit_current_month: boolean;
};

export type LastReading = {
  reading: string;
  date: string;
  reader: string;
};

/** Division object sent on route customers (match by id to GET /divisions). */
export type RouteDivision = {
  id: number;
  code: string | null;
  name: string;
};

/** One customer row from GET /meter-reading/missed-readings. */
export type MissedReadingCustomer = {
  id: number;
  connection_number: string;
  name: string;
  phone?: string | null;
  address?: string | null;
  division_id?: number | null;
  division_name?: string | null;
  meter_id?: number | null;
  meter_number?: string | null;
  last_reading_date?: string | null;
  outstanding?: number | string | null;
};

/** Saved on the phone after downloading the previous finished month's missed list. */
export type MissedMonthReport = {
  month: string;
  customerIds: number[];
};

/** One row of GET /divisions. customers_count includes inactive customers. */
export type DivisionListItem = {
  id: number;
  code: string | null;
  name: string;
  description?: string | null;
  is_active: boolean;
  customers_count: number;
};

export type RouteCustomer = {
  id: number;
  connection_number: string;
  name: string;
  address: string;
  phone: string | null;
  profile_photo_url?: string | null;
  customer_type?: string;
  wallet_balance?: number | string | null;
  division_id?: number | null;
  division?: RouteDivision | null;
  meter: Meter | null;
  last_reading: LastReading | null;
  reading_status?: ReadingStatus | null;
  status: string;
  billing_status?: string | null;
  connection_status?: string | null;
  is_disconnected?: boolean | null;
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
    profile_photo_url?: string | null;
    status: string;
    billing_status?: string | null;
    connection_status?: string | null;
    is_disconnected?: boolean | null;
    customer_type: string;
    wallet_balance?: number | string | null;
  };
  meter: Meter | null;
  reading_status?: ReadingStatus | null;
  recent_readings: RecentReading[];
};

/** GET /meter-reading/customers/{id}/history: last 12 readings for the active meter. */
export type CustomerHistory = {
  customer_name?: string;
  connection_number?: string;
  total_readings?: number;
  readings?: {
    reading_date: string;
    previous_reading: string | number;
    current_reading: string | number;
    consumption: string | number;
    reader_name?: string | null;
    reading_type?: string | null;
    meter_condition?: string | null;
    notes?: string | null;
  }[];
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
  gps_latitude?: number;
  gps_longitude?: number;
};

export type MeterLocation = {
  meter_id: number;
  meter_number?: string;
  latitude: number | string | null;
  longitude: number | string | null;
  location_notes?: string | null;
  has_location?: boolean;
  maps_url?: string | null;
  customer?: {
    id?: number;
    name?: string;
    account_number?: string;
    profile_photo_url?: string | null;
  } | null;
};

export type ServerPayment = {
  receipt_number?: string;
  payment_amount?: string | number;
  payment_method?: string;
  payment_date?: string;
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
  paid_amount?: string | number;
  balance?: string | number;
  wallet_balance?: string | number;
  wallet_applied?: string | number;
  amount_due?: string | number;
  due_date?: string;
  status?: string;
  payment?: ServerPayment | null;
};

export type SubmitReadingResult = {
  reading_id: number;
  customer?: {
    wallet_balance?: string | number | null;
  };
  meter: {
    previous_reading: string | number;
    current_reading: string | number;
    consumption: string | number;
  };
  bill?: ServerBill | null;
  receipt_data?: {
    receipt_number?: string;
    charges?: ServerBill;
    payment?: ServerPayment | null;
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
      customer?: {
        wallet_balance?: string | number | null;
      };
      bill?: ServerBill;
      receipt_data?: {
        receipt_number?: string;
        charges?: ServerBill;
        payment?: ServerPayment | null;
      } | null;
    };
    error?: string | { message?: string };
  }>;
};

export type QrScanResult = {
  meter: {
    id: number;
    meter_number: string;
    current_reading?: string | number;
  };
  customer: {
    id: number;
    account_number?: string;
    name: string;
    address?: string;
    phone?: string | null;
    profile_photo_url?: string | null;
    status?: string | null;
    billing_status?: string | null;
    connection_status?: string | null;
    is_disconnected?: boolean | null;
  };
};

export type CreateBillResult = {
  reading_id: number;
  bill: ServerBill;
  receipt_data?: {
    receipt_number?: string;
    charges?: ServerBill;
    payment?: ServerPayment | null;
  } | null;
};

export type CustomerPaymentBills = {
  customer?: {
    profile_photo_url?: string | null;
    wallet_balance?: string | number | null;
  };
  bills?: Array<{
    id: number;
    bill_number?: string;
    bill_date?: string;
    due_date?: string;
    balance_amount?: string | number;
    wallet_applied?: string | number;
    amount_due?: string | number;
    status?: string;
    is_overdue?: boolean;
  }>;
  summary?: {
    total_outstanding?: string | number;
    wallet_applied?: string | number;
    amount_due?: string | number;
    overdue_amount?: string | number;
  };
};
