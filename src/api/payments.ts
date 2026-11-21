import { apiRequest } from '@/api/client';
import type { CustomerPaymentBills } from '@/api/types';

export function getCustomerPaymentBills(token: string, customerId: number) {
  return apiRequest<CustomerPaymentBills>(`/payments/customer/${customerId}/bills`, { token });
}
