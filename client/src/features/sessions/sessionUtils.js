import { serverNow } from '../../utils/serverClock.js';

export function getSessionSpentSeconds(session, now = serverNow()) {
  if (now === null || now === undefined) return null;
  const savedSeconds = Math.max(0, Number(session?.spentSeconds) || 0);
  if (session?.status !== 'active' || !session.lastResumedAt) {
    return savedSeconds;
  }
  const resumedAt = new Date(session.lastResumedAt).getTime();
  if (!Number.isFinite(resumedAt)) {
    return savedSeconds;
  }
  const elapsed = Math.max(0, Math.floor((now - resumedAt) / 1000));
  return Math.min(Number(session.plannedMinutes) * 60, savedSeconds + elapsed);
}

export function getSessionRemainingSeconds(session, now = serverNow()) {
  if (!session) return 0;
  if (now === null || now === undefined) return null;
  const plannedSeconds = Math.max(0, Number(session.plannedMinutes) * 60 || 0);
  return Math.max(0, plannedSeconds - getSessionSpentSeconds(session, now));
}
