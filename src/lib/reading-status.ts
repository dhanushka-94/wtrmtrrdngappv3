import type { MissedMonthReport, RouteCustomer } from '@/api/types';
import { currentCycle, cycleOfTimestamp, cyclesBetween, previousCycle } from '@/lib/billing-cycle';
import type { QueuedReading, SavedBill } from '@/storage/offline';

/**
 * read: a reading exists this month (shows on the home Read list).
 * missed: not read this month, and the previous finished month is missing (server missed-readings
 *   list) or the server lists other missed months. Shown under Missed readings; new readings are
 *   blocked. Only the office web can add the missed months.
 * pending: not read this month, and last month was read.
 */
export type ReadStatus = 'read' | 'missed' | 'pending';

/** Months (YYYY-MM) of every reading saved on this phone, by customer. */
export function localCyclesByCustomer(bills: SavedBill[], queue: QueuedReading[]) {
  const map = new Map<number, Set<string>>();
  const add = (customerId: number, ...values: (string | null | undefined)[]) => {
    let cycles = map.get(customerId);
    if (!cycles) {
      cycles = new Set();
      map.set(customerId, cycles);
    }
    for (const value of values) {
      const cycle = cycleOfTimestamp(value);
      if (cycle) cycles.add(cycle);
    }
  };
  for (const bill of bills) add(bill.customerId, bill.readingDate, bill.issuedAt);
  for (const reading of queue) {
    if (reading.status === 'failed') continue;
    add(reading.customerId, reading.readingDate, reading.offlineTimestamp);
  }
  return map;
}

function tailMissedCycles(cycles: string[], now: Date) {
  let latest = '';
  for (const cycle of cycles) if (cycle > latest) latest = cycle;
  return latest ? cyclesBetween(latest, previousCycle(now)) : [];
}

/**
 * Missed months for one customer.
 * - If the customer is on the downloaded previous-month missed list, that month is included (unless
 *   this phone already has a reading for it).
 * - Server reading_status.missed_months are included the same way.
 * - Without a downloaded list, fall back to: no reading in the previous finished month.
 */
export function missedMonthsFor(
  knownCycles: string[],
  serverMissed: string[] | null | undefined,
  monthReport: MissedMonthReport | null | undefined,
  customerId: number,
  now = new Date(),
) {
  const current = currentCycle(now);
  const previous = previousCycle(now);
  const known = new Set(knownCycles.filter(Boolean));
  const missed = new Set<string>();

  if (monthReport?.month && monthReport.month < current && monthReport.customerIds.includes(customerId) && !known.has(monthReport.month)) {
    missed.add(monthReport.month);
  }

  if (serverMissed) {
    for (const cycle of serverMissed) {
      if (cycle && cycle < current && !known.has(cycle)) missed.add(cycle);
    }
  } else if (!monthReport) {
    // Offline fallback before the first missed-list download.
    if (previous && previous < current && !known.has(previous)) missed.add(previous);
    if (known.size > 0) {
      for (const cycle of tailMissedCycles([...known], now)) {
        if (!known.has(cycle)) missed.add(cycle);
      }
    }
  }

  return [...missed].sort();
}

export function customerReadState(
  knownCycles: string[],
  serverMissed: string[] | null | undefined,
  monthReport: MissedMonthReport | null | undefined,
  customerId: number,
  now = new Date(),
): { status: ReadStatus; missed: string[] } {
  const missed = missedMonthsFor(knownCycles, serverMissed, monthReport, customerId, now);
  // A reading taken today / this month counts as Read on the home list, even if an earlier month
  // is still missing. Missed months still block adding another reading on the customer screen.
  if (knownCycles.includes(currentCycle(now))) return { status: 'read', missed };
  if (missed.length > 0) return { status: 'missed', missed };
  return { status: 'pending', missed };
}

function routeKnownCycles(customer: RouteCustomer, local: Map<number, Set<string>>) {
  return [cycleOfTimestamp(customer.last_reading?.date), ...(local.get(customer.id) ?? [])];
}

export function routeCustomerState(
  customer: RouteCustomer,
  local: Map<number, Set<string>>,
  monthReport: MissedMonthReport | null | undefined,
  now = new Date(),
) {
  return customerReadState(
    routeKnownCycles(customer, local),
    customer.reading_status?.missed_months ?? null,
    monthReport,
    customer.id,
    now,
  );
}

export function routeCustomerStatus(
  customer: RouteCustomer,
  local: Map<number, Set<string>>,
  monthReport: MissedMonthReport | null | undefined,
  now = new Date(),
): ReadStatus {
  return routeCustomerState(customer, local, monthReport, now).status;
}

export function routeCustomerMissedCycles(
  customer: RouteCustomer,
  local: Map<number, Set<string>>,
  monthReport: MissedMonthReport | null | undefined,
  now = new Date(),
) {
  return routeCustomerState(customer, local, monthReport, now).missed;
}
