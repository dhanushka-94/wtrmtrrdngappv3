// Built once: creating an Intl formatter is slow on phones and this runs for every route row.
const COLOMBO_DAY_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Colombo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function todayInColombo(now = new Date()) {
  return COLOMBO_DAY_FORMAT.format(now);
}

export function isCurrentColomboMonth(value: string | null | undefined, now = new Date()) {
  if (!value) return false;
  const day = colomboDay(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  return day.slice(0, 7) === todayInColombo(now).slice(0, 7);
}

/**
 * Calendar day (YYYY-MM-DD) in Colombo time. Date-only values stay as they are; timestamps
 * (often UTC) are converted, so a reading saved just after midnight in Colombo keeps its day.
 */
export function colomboDay(value: string | null | undefined) {
  if (!value) return '';
  const plain = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(plain)) return plain;
  const date = new Date(plain);
  if (Number.isNaN(date.getTime())) return plain.slice(0, 10);
  return todayInColombo(date);
}

export function currentColomboMonthLabel(now = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Colombo',
    month: 'long',
    year: 'numeric',
  }).format(now);
}

export function msUntilNextColomboMidnight(now = new Date()) {
  const [year, month, day] = todayInColombo(now).split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const nextDate = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
  return new Date(`${nextDate}T00:00:00+05:30`).getTime() - now.getTime();
}

export function formatColomboDateTime(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Colombo',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatActivityStamp(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Colombo',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
  let hour = Number(part('hour'));
  if (!Number.isFinite(hour)) hour = 0;
  if (hour === 24) hour = 0;
  const period = hour >= 12 ? 'PM' : 'AM';
  const hourText = String(hour).padStart(2, '0');
  return `${part('day')} ${part('month')} ${part('year')}, ${hourText}:${part('minute')} ${period}`;
}

export function formatDisplayDate(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Colombo',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatLkr(value: string | number | null | undefined) {
  const amount = Number(value ?? 0);
  const safe = Number.isFinite(amount) ? amount : 0;
  return `LKR ${safe.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function colomboTimestamp(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '00';
  return `${value('year')}-${value('month')}-${value('day')}T${value('hour')}:${value('minute')}:${value('second')}+05:30`;
}

export function formatReading(value: string | number | null | undefined) {
  if (value == null || value === '') return '—';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return String(value);
  return amount.toLocaleString('en-LK', { maximumFractionDigits: 2 });
}

export function numericReading(value: string) {
  return value.replace(/[^0-9]/g, '').slice(0, 5);
}

export function readingBlockReason(entered: string, minimum: number) {
  const trimmed = entered.trim();
  if (!trimmed) return 'Enter the meter reading.';
  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount < 0) return 'Enter a reading of 0 or more.';
  if (amount < minimum) {
    return `This reading is below the current meter reading of ${formatReading(minimum)}.`;
  }
  return null;
}
