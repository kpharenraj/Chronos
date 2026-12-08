import { DateTime } from 'luxon';

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function parseDate(dateStr) {
  if (!isValidDateStr(dateStr)) {
    return null;
  }
  return DateTime.fromISO(dateStr, { zone: 'UTC' });
}

function badDateRange(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

export function isValidTimezone(timezone) {
  if (typeof timezone !== 'string' || !timezone.trim()) {
    return false;
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format();
    return true;
  } catch {
    return false;
  }
}

export function todayIn(timezone = DEFAULT_TIMEZONE, instant = DateTime.now()) {
  return DateTime.fromJSDate(
    DateTime.isDateTime(instant) ? instant.toJSDate() : instant
  ).setZone(timezone).toISODate();
}

export function nowMinutesIn(timezone = DEFAULT_TIMEZONE, instant = DateTime.now()) {
  const current = DateTime.fromJSDate(
    DateTime.isDateTime(instant) ? instant.toJSDate() : instant
  ).setZone(timezone);
  return current.hour * 60 + current.minute;
}

export function isValidDateStr(dateStr) {
  if (typeof dateStr !== 'string' || !datePattern.test(dateStr)) {
    return false;
  }
  const parsed = DateTime.fromISO(dateStr, { zone: 'UTC' });
  return parsed.isValid && parsed.toISODate() === dateStr;
}

export function addDays(dateStr, amount) {
  const parsed = parseDate(dateStr);
  if (!parsed || !Number.isInteger(amount)) {
    throw badDateRange('date must be valid and day offset must be an integer');
  }
  return parsed.plus({ days: amount }).toISODate();
}

export function dateRange(from, to) {
  const start = parseDate(from);
  const end = parseDate(to);
  if (!start || !end) {
    throw badDateRange('from and to must be valid YYYY-MM-DD dates');
  }
  if (from > to) {
    throw badDateRange('from must be on or before to');
  }
  const dayCount = end.diff(start, 'days').days + 1;
  if (dayCount > 366) {
    throw badDateRange('date range cannot exceed 366 days');
  }
  return Array.from({ length: dayCount }, (_, index) => (
    start.plus({ days: index }).toISODate()
  ));
}

export function weekdayOf(dateStr) {
  const parsed = parseDate(dateStr);
  if (!parsed) {
    throw badDateRange('date must be a valid YYYY-MM-DD date');
  }
  return parsed.weekday % 7;
}
