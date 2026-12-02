/** True when the server marks the connection as disconnected. */
export function isDisconnectedCustomer(customer: {
  status?: string | null;
  billing_status?: string | null;
  connection_status?: string | null;
  is_disconnected?: boolean | null;
}): boolean {
  if (customer.is_disconnected === true) return true;
  return [customer.status, customer.billing_status, customer.connection_status].some(
    (value) => typeof value === 'string' && value.trim().toLowerCase() === 'disconnected',
  );
}
