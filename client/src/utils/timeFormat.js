function parse24h(time) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) {
    throw new RangeError('time must use HH:mm');
  }
  return { hour: Number(match[1]), minute: match[2] };
}

export function formatTime(time, format = '12h') {
  if (format === '24h') {
    parse24h(time);
    return time;
  }
  if (format !== '12h') {
    throw new RangeError('format must be 12h or 24h');
  }
  const { hour, minute } = parse24h(time);
  const period = hour < 12 ? 'AM' : 'PM';
  return `${hour % 12 || 12}:${minute} ${period}`;
}

export function formatRange(startTime, endTime, format = '12h') {
  return `${formatTime(startTime, format)} - ${formatTime(endTime, format)}`;
}

export function parse12h(hour, minute, ampm) {
  const hourNumber = Number(hour);
  const minuteNumber = Number(minute);
  if (!Number.isInteger(hourNumber) || hourNumber < 1 || hourNumber > 12) {
    throw new RangeError('hour must be an integer from 1 to 12');
  }
  if (!Number.isInteger(minuteNumber) || minuteNumber < 0 || minuteNumber > 59) {
    throw new RangeError('minute must be an integer from 0 to 59');
  }
  if (!['AM', 'PM'].includes(ampm)) {
    throw new RangeError('ampm must be AM or PM');
  }

  const hour24 = (hourNumber % 12) + (ampm === 'PM' ? 12 : 0);
  return `${String(hour24).padStart(2, '0')}:${String(minuteNumber).padStart(2, '0')}`;
}
