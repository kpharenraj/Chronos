import { addDays, todayStr } from './time.js';

export const FIRED_NOTIFICATIONS_KEY = 'chronos:notified:v2';
const legacyNotificationKey = /^notified:\d{4}-\d{2}-\d{2}$/;
const retentionMs = 7 * 24 * 60 * 60 * 1000;
const maxEntries = 200;

function getStorage(storage) {
  try {
    return storage || globalThis.localStorage;
  } catch (error) {
    console.error('Chronos notification storage is unavailable', error);
    return null;
  }
}

function removeKey(storage, key) {
  try {
    storage.removeItem(key);
    return true;
  } catch (error) {
    console.error(`Could not remove Chronos storage key "${key}"`, error);
    return false;
  }
}

function getKeys(storage) {
  try {
    return Array.from({ length: storage.length }, (_, index) => storage.key(index))
      .filter(Boolean);
  } catch (error) {
    console.error('Could not inspect Chronos browser storage', error);
    return [];
  }
}

function normalizeFired(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const result = {};
  for (const [date, events] of Object.entries(value)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !events || typeof events !== 'object' || Array.isArray(events)) {
      return null;
    }
    result[date] = {};
    for (const [key, timestamp] of Object.entries(events)) {
      const numericTimestamp = Number(timestamp);
      if (!key || !Number.isFinite(numericTimestamp)) return null;
      result[date][key] = numericTimestamp;
    }
  }
  return result;
}

function pruneFired(value, today) {
  const keepDates = new Set([today, addDays(today, -1)]);
  const entries = Object.entries(value)
    .flatMap(([date, events]) => (
      keepDates.has(date)
        ? Object.entries(events).map(([key, timestamp]) => ({ date, key, timestamp }))
        : []
    ))
    .sort((left, right) => right.timestamp - left.timestamp)
    .slice(0, maxEntries);
  const pruned = {};
  for (const entry of entries) {
    pruned[entry.date] ||= {};
    pruned[entry.date][entry.key] = entry.timestamp;
  }
  return pruned;
}

function parseJsonOrRemove(storage, key, raw) {
  try {
    return JSON.parse(raw);
  } catch (error) {
    console.error(`Could not read Chronos storage key "${key}"`, error);
    removeKey(storage, key);
    return null;
  }
}

function getStoredTimestamp(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const fields = [
    'createdAt',
    'updatedAt',
    'startedAt',
    'endedAt',
    'timestamp',
    'savedAt',
    'expiresAt'
  ];
  const timestamps = fields
    .map((field) => value[field])
    .filter(Boolean)
    .map((timestamp) => new Date(timestamp).getTime())
    .filter(Number.isFinite);
  return timestamps.length ? Math.max(...timestamps) : null;
}

function cleanupOldChronosKeys(storage, nowMs) {
  const cutoff = nowMs - retentionMs;
  for (const key of getKeys(storage)) {
    if (key === FIRED_NOTIFICATIONS_KEY) continue;
    if (legacyNotificationKey.test(key)) {
      removeKey(storage, key);
      continue;
    }

    const legacyPomodoroDate = /^(?:chronos:)?(?:pomodoro|timer):(\d{4}-\d{2}-\d{2})$/.exec(key);
    if (legacyPomodoroDate) {
      const keyDate = new Date(`${legacyPomodoroDate[1]}T00:00:00Z`).getTime();
      if (keyDate < cutoff) removeKey(storage, key);
      continue;
    }
    if (!key.startsWith('chronos:') && !key.startsWith('pomodoro:')) continue;

    let raw;
    try {
      raw = storage.getItem(key);
    } catch (error) {
      console.error(`Could not read Chronos storage key "${key}"`, error);
      continue;
    }
    if (!raw) continue;
    const value = parseJsonOrRemove(storage, key, raw);
    const timestamp = getStoredTimestamp(value);
    if (timestamp !== null && timestamp < cutoff) removeKey(storage, key);
  }
}

function writeFired(storage, value) {
  try {
    storage.setItem(FIRED_NOTIFICATIONS_KEY, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error('Could not save Chronos notification history', error);
    return false;
  }
}

export function cleanupStorage({
  storage: requestedStorage,
  today,
  timezone,
  now = Date.now()
} = {}) {
  const storage = getStorage(requestedStorage);
  if (!storage) return false;
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(nowMs)) {
    console.error('Could not clean Chronos storage with an invalid timestamp');
    return false;
  }
  const currentDate = today || todayStr(timezone, new Date(nowMs));

  cleanupOldChronosKeys(storage, nowMs);
  let fired = {};
  let raw;
  try {
    raw = storage.getItem(FIRED_NOTIFICATIONS_KEY);
  } catch (error) {
    console.error('Could not read Chronos notification history', error);
  }
  if (raw) {
    const parsed = parseJsonOrRemove(storage, FIRED_NOTIFICATIONS_KEY, raw);
    fired = normalizeFired(parsed) || {};
    if (parsed && !normalizeFired(parsed)) removeKey(storage, FIRED_NOTIFICATIONS_KEY);
  }
  const pruned = pruneFired(fired, currentDate);
  if (JSON.stringify(pruned) === JSON.stringify(fired)) return true;
  if (writeFired(storage, pruned)) return true;

  cleanupOldChronosKeys(storage, nowMs);
  return writeFired(storage, pruned);
}

export function readFiredNotifications({
  storage: requestedStorage,
  today,
  timezone
} = {}) {
  const storage = getStorage(requestedStorage);
  if (!storage) return {};
  let raw;
  try {
    raw = storage.getItem(FIRED_NOTIFICATIONS_KEY);
  } catch (error) {
    console.error('Could not read Chronos notification history', error);
    return {};
  }
  if (!raw) return {};
  const parsed = parseJsonOrRemove(storage, FIRED_NOTIFICATIONS_KEY, raw);
  const normalized = normalizeFired(parsed);
  if (!normalized) {
    removeKey(storage, FIRED_NOTIFICATIONS_KEY);
    return {};
  }
  return normalized;
}

export function saveFiredNotifications(value, {
  storage: requestedStorage,
  today,
  timezone,
  now
} = {}) {
  const storage = getStorage(requestedStorage);
  if (!storage) return false;
  const normalized = normalizeFired(value);
  if (!normalized) {
    console.error('Refusing to save invalid Chronos notification history');
    return false;
  }
  const nowMs = now instanceof Date ? now.getTime() : Number(now ?? Date.now());
  if (!Number.isFinite(nowMs)) {
    console.error('Refusing to save Chronos notification history with an invalid timestamp');
    return false;
  }
  const currentDate = today || todayStr(timezone, new Date(nowMs));
  const pruned = pruneFired(normalized, currentDate);
  if (writeFired(storage, pruned)) return true;
  cleanupStorage({ storage, today, timezone, now });
  return writeFired(storage, pruned);
}
