import { colomboDay, todayInColombo } from '@/lib/format';

/**
 * A billing cycle is one calendar month in Asia/Colombo: the 1st to the last day of the month.
 * Cycles are keyed 'YYYY-MM', for example '2026-12' is December 2026.
 */

function shiftMonth(year: number, month: number, delta: number) {
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

function keyOf(year: number, month: number) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/** Cycle key for a Colombo calendar day (YYYY-MM-DD). */
export function cycleOfDay(day: string | null | undefined) {
  const match = (day ?? '').match(/^(\d{4})-(\d{2})-\d{2}$/);
  return match ? `${match[1]}-${match[2]}` : '';
}

/** Cycle key for a reading timestamp or date (converted to the Colombo day first). */
export function cycleOfTimestamp(value: string | null | undefined) {
  return cycleOfDay(colomboDay(value));
}

export function currentCycle(now = new Date()) {
  return cycleOfDay(todayInColombo(now));
}

export function previousCycle(now = new Date()) {
  const [year, month] = currentCycle(now).split('-').map(Number);
  const prev = shiftMonth(year, month, -1);
  return keyOf(prev.year, prev.month);
}

/** Every cycle after `from` up to and including `through`, oldest first ('2026-09' → '2026-10', '2026-11'). */
export function cyclesBetween(from: string, through: string) {
  const [year, month] = from.split('-').map(Number);
  if (!year || !month || !/^\d{4}-\d{2}$/.test(through)) return [];
  const out: string[] = [];
  let cursor = shiftMonth(year, month, 1);
  // A reading older than ten years is treated as a data problem, not a list of 120 months.
  for (let i = 0; i < 120; i++) {
    const key = keyOf(cursor.year, cursor.month);
    if (key > through) break;
    out.push(key);
    cursor = shiftMonth(cursor.year, cursor.month, 1);
  }
  return out;
}

/** Short name for a cycle key, for example '2026-11' → 'Nov 2026'. */
export function shortCycleLabel(cycle: string) {
  const [year, month] = cycle.split('-').map(Number);
  if (!year || !month) return '';
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', year: 'numeric' }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  );
}

/** Readable name for a cycle key, for example '2026-12' → 'December 2026'. */
export function cycleLabel(cycle: string) {
  const [year, month] = cycle.split('-').map(Number);
  if (!year || !month) return '';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  );
}
