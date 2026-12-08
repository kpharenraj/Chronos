import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezonePlugin from 'dayjs/plugin/timezone.js';

dayjs.extend(utc);
dayjs.extend(timezonePlugin);

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export function nowInUserTz(timezone = DEFAULT_TIMEZONE, instant = dayjs()) {
  return dayjs(instant).tz(timezone);
}

export function atTimeInUserTz(dateStr, time, timezone = DEFAULT_TIMEZONE) {
  return dayjs.tz(`${dateStr}T${time}`, timezone);
}

export function todayStr(timezone = DEFAULT_TIMEZONE, instant = dayjs()) {
  return nowInUserTz(timezone, instant).format('YYYY-MM-DD');
}

export function minutesNow(timezone = DEFAULT_TIMEZONE, instant = dayjs()) {
  const current = nowInUserTz(timezone, instant);
  return current.hour() * 60 + current.minute() + current.second() / 60;
}

export function addDays(dateStr, amount) {
  return dayjs.utc(dateStr).add(amount, 'day').format('YYYY-MM-DD');
}

export function weekdayOf(dateStr) {
  return dayjs.utc(dateStr).day();
}

export function formatDate(dateStr, format = 'D MMM YYYY') {
  return dayjs.utc(dateStr).format(format);
}

export function toMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function formatDuration(minutes) {
  const totalMinutes = Math.max(0, Math.floor(minutes));
  const hours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${remainingMinutes}m` : `${remainingMinutes}m`;
}

export function getBlockState(block, log, now) {
  if (log?.status === 'done') {
    return 'done';
  }
  if (log?.status === 'skipped') {
    return 'skipped';
  }

  const currentMinutes = now.hour() * 60 + now.minute() + now.second() / 60;
  const start = toMinutes(block.startTime);
  const end = toMinutes(block.endTime);

  if (currentMinutes >= start && currentMinutes < end) {
    return 'current';
  }
  return currentMinutes >= end ? 'missed' : 'upcoming';
}
