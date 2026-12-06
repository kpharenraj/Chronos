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
