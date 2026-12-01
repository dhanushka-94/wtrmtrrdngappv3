import type { DivisionListItem, RouteCustomer } from '@/api/types';

export const ALL_DIVISIONS = 'all';
export const UNASSIGNED_DIVISION = 'unassigned';

export type DivisionOption = {
  /** 'id:{division_id}', 'unassigned', or 'name:{text}' for routes saved before division fields existed. */
  key: string;
  name: string;
  count: number;
};

/**
 * Old route data (saved before the server sent division fields) only has the address.
 * "{Division}, Dunsinane Estate, Nuwara Eliya" → "Division". Used only until the route is downloaded again.
 */
function legacyDivisionName(address: string | null | undefined) {
  const text = (address ?? '').trim();
  if (!text) return 'Unassigned';
  const estateMatch = text.match(/^(.+?),\s*Dunsinane Estate\b/i);
  if (estateMatch?.[1]) return estateMatch[1].trim();
  const first = text.split(',')[0]?.trim();
  return first || 'Unassigned';
}

function hasDivisionFields(customer: RouteCustomer) {
  return 'division' in customer || 'division_id' in customer;
}

export function customerDivisionKey(customer: RouteCustomer): string {
  if (!hasDivisionFields(customer)) return `name:${legacyDivisionName(customer.address)}`;
  const id = customer.division?.id ?? customer.division_id ?? null;
  return id != null ? `id:${id}` : UNASSIGNED_DIVISION;
}

function customerDivisionName(customer: RouteCustomer) {
  if (!hasDivisionFields(customer)) return legacyDivisionName(customer.address);
  return customer.division?.name?.trim() || 'Unassigned';
}

/**
 * Selector rows come from today's route, so a division with no customers on the route is not shown.
 * Names use the GET /divisions list when it has the id, otherwise the name on the customer.
 */
export function buildDivisionOptions(customers: RouteCustomer[], apiDivisions?: DivisionListItem[] | null): DivisionOption[] {
  const counts = new Map<string, number>();
  const routeNames = new Map<string, string>();
  for (const customer of customers) {
    const key = customerDivisionKey(customer);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (!routeNames.has(key)) routeNames.set(key, customerDivisionName(customer));
  }

  const apiNames = new Map<string, string>();
  for (const division of apiDivisions ?? []) {
    apiNames.set(`id:${division.id}`, division.name.trim());
  }

  const options: DivisionOption[] = [...counts.entries()].map(([key, count]) => ({
    key,
    count,
    name:
      key === UNASSIGNED_DIVISION
        ? 'Unassigned'
        : (apiNames.get(key) ?? routeNames.get(key) ?? key),
  }));

  return options.sort((left, right) => {
    if (left.key === UNASSIGNED_DIVISION) return 1;
    if (right.key === UNASSIGNED_DIVISION) return -1;
    return left.name.localeCompare(right.name);
  });
}

/** Keep the chosen division only if the new route still has customers in it. */
export function validDivisionFilter(current: string, customers: RouteCustomer[]) {
  if (current === ALL_DIVISIONS) return current;
  return buildDivisionOptions(customers).some((option) => option.key === current) ? current : ALL_DIVISIONS;
}
