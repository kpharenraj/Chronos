import dayjs from 'dayjs';

export function getSessionSpentSeconds(session, now = dayjs()) {
  const savedSeconds = Math.max(0, Number(session?.spentSeconds) || 0);
  if (session?.status !== 'active' || !session.lastResumedAt) {
    return savedSeconds;
  }
  const resumedAt = dayjs(session.lastResumedAt);
  if (!resumedAt.isValid()) {
    return savedSeconds;
  }
  const elapsed = Math.max(0, Math.floor((now.valueOf() - resumedAt.valueOf()) / 1000));
  return Math.min(Number(session.plannedMinutes) * 60, savedSeconds + elapsed);
}

export function getSessionRemainingSeconds(session, now = dayjs()) {
  if (!session) return 0;
  const plannedSeconds = Math.max(0, Number(session.plannedMinutes) * 60 || 0);
  return Math.max(0, plannedSeconds - getSessionSpentSeconds(session, now));
}
