import {
  addDays,
  atTimeInUserTz,
  weekdayOf
} from './time.js';
import {
  buildBlockNotificationEvents,
  createNotificationEvent
} from '../../../shared/notificationRules.mjs';

const fiveMinutes = 5 * 60 * 1000;
const dispatchLockKey = 'chronos:notification:dispatch-lock';
let dispatchChannel;
let fallbackDispatchRunning = false;
const dispatchOwner = globalThis.crypto?.randomUUID?.()
  || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function getId(value) {
  return String(value?._id || value?.id || value || '');
}

function getCollections(sessions) {
  if (Array.isArray(sessions)) {
    return {
      logs: sessions.filter((session) => !session.taskId),
      taskSessions: sessions.filter((session) => session.taskId)
    };
  }
  return {
    logs: sessions?.logs || sessions?.blockLogs || [],
    taskSessions: sessions?.taskSessions || sessions?.tasks || []
  };
}

function getBlockLog(logs, date, blockId) {
  return logs.find((log) => (
    log.date === date && getId(log.block) === blockId
  ));
}

function isPending(logs, date, blockId) {
  const log = getBlockLog(logs, date, blockId);
  return !log || log.status === 'pending';
}

function isScheduled(block, date) {
  return block.daysOfWeek?.includes(weekdayOf(date));
}

function wasFired(fired, date, key) {
  if (fired instanceof Set) return fired.has(key);
  return Boolean(fired?.[date] && Object.prototype.hasOwnProperty.call(fired[date], key));
}

function getFiredTimestamp(fired, date, key) {
  if (fired instanceof Set) return fired.has(key) ? Number.POSITIVE_INFINITY : null;
  const timestamp = fired?.[date]?.[key];
  return Number.isFinite(Number(timestamp)) ? Number(timestamp) : null;
}

function getDateEvents({ blocks, logs, date, timezone }) {
  const result = [];
  for (const block of blocks) {
    if (!isScheduled(block, date)) continue;
    const start = atTimeInUserTz(date, `${block.startTime}:00`, timezone);
    const end = atTimeInUserTz(date, `${block.endTime}:00`, timezone);
    if (!start.isValid() || !end.isValid()) continue;

    result.push(...buildBlockNotificationEvents({
      date,
      block,
      startAt: start.valueOf(),
      endAt: end.valueOf(),
      pending: isPending(logs, date, getId(block))
    }));
  }
  return result;
}

export function computeDueNotifications({
  blocks = [],
  sessions = [],
  nowInUserTz,
  fired = {}
}) {
  if (!nowInUserTz?.isValid?.()) return [];
  const nowMs = nowInUserTz.valueOf();
  const timezone = nowInUserTz.$x?.$timezone;
  const today = nowInUserTz.format('YYYY-MM-DD');
  const dates = [addDays(today, -1), today];
  const { logs, taskSessions } = getCollections(sessions);
  const notifications = [];
  const seen = new Set();

  for (const date of dates) {
    for (const notification of getDateEvents({ blocks, logs, date, timezone })) {
      if (notification.dueAt > nowMs || wasFired(fired, date, notification.key)) continue;
      if (!seen.has(notification.key)) {
        seen.add(notification.key);
        notifications.push(notification);
      }
    }
  }

  const blocksById = new Map(blocks.map((block) => [getId(block), block]));
  const nextTaskEnds = new Map();
  for (const session of taskSessions) {
    if (!['done', 'skipped'].includes(session.status) || !session.endedAt || !dates.includes(session.date)) continue;
    const block = blocksById.get(getId(session.block));
    if (!block || !isScheduled(block, session.date)) continue;
    const dueAt = new Date(session.endedAt).getTime();
    if (!Number.isFinite(dueAt)) continue;
    const notification = createNotificationEvent({
      date: session.date,
      blockId: getId(block),
      type: 'pick-next',
      startTime: block.startTime,
      endTime: block.endTime,
      blockTitle: block.title,
      dueAt
    });
    const finishedTasks = new Set(taskSessions
      .filter((taskSession) => (
        taskSession.date === session.date
        && getId(taskSession.block) === getId(block)
        && ['done', 'skipped'].includes(taskSession.status)
      ))
      .map((taskSession) => getId(taskSession.taskId)));
    if (!(block.tasks || []).some((task) => !finishedTasks.has(getId(task)))) continue;
    const previous = nextTaskEnds.get(notification.key);
    if (!previous || dueAt > previous.dueAt) nextTaskEnds.set(notification.key, notification);
  }
  for (const notification of nextTaskEnds.values()) {
    const previousTimestamp = getFiredTimestamp(fired, notification.date, notification.key);
    if (
      notification.dueAt <= nowMs
      && !seen.has(notification.key)
      && (previousTimestamp === null || notification.dueAt > previousTimestamp)
    ) {
      seen.add(notification.key);
      notifications.push(notification);
    }
  }

  return notifications.sort((left, right) => left.dueAt - right.dueAt);
}

export function splitDueNotifications(
  notifications,
  nowMs,
  catchUpWindowMs = 2 * 60 * 1000
) {
  return notifications.reduce((result, notification) => {
    const bucket = nowMs - notification.dueAt <= catchUpWindowMs
      ? result.recent
      : result.missed;
    bucket.push(notification);
    return result;
  }, { recent: [], missed: [] });
}

export function formatNotificationBatch(notifications) {
  return {
    message: notifications.map((notification) => notification.message).join('\n'),
    tag: notifications.length === 1
      ? notifications[0].tag || `chronos:${notifications[0].blockId}:${notifications[0].type}`
      : `chronos:${notifications
        .map(({ blockId, type }) => `${blockId}:${type}`)
        .sort()
        .join('|')}`
  };
}

export function formatMissedNotification(notifications) {
  return `While you were away: ${notifications
    .map((notification) => notification.message)
    .join('; ')}`;
}

export async function showNotificationBatch({
  notifications,
  permission,
  windowRef = globalThis.window,
  navigatorRef = globalThis.navigator
}) {
  if (permission !== 'granted' || !windowRef?.Notification) return false;
  const { message, tag } = formatNotificationBatch(notifications);
  const fallback = () => {
    try {
      new windowRef.Notification('Chronos', { body: message, tag });
      return true;
    } catch (error) {
      console.error('Could not display a browser notification', error);
      return false;
    }
  };
  if (!navigatorRef?.serviceWorker) return fallback();
  try {
    const registration = await navigatorRef.serviceWorker.getRegistration();
    if (typeof registration?.showNotification === 'function') {
      await registration.showNotification('Chronos', { body: message, tag });
      return true;
    }
  } catch (error) {
    console.error('Could not use the service worker for a notification', error);
  }
  return fallback();
}

export async function deliverNotificationBatch({
  notifications,
  permission,
  onInApp,
  windowRef = globalThis.window,
  navigatorRef = globalThis.navigator
}) {
  const { message } = formatNotificationBatch(notifications);
  if (permission === 'granted') {
    await showNotificationBatch({
      notifications,
      permission,
      windowRef,
      navigatorRef
    });
  }
  onInApp?.(message);
  return message;
}

export function getNextNotificationAt({ blocks = [], sessions = [], nowInUserTz }) {
  if (!nowInUserTz?.isValid?.()) return null;
  const { logs } = getCollections(sessions);
  const timezone = nowInUserTz.$x?.$timezone;
  const nowMs = nowInUserTz.valueOf();
  let next = null;

  for (let offset = 0; offset <= 7; offset += 1) {
    const date = addDays(nowInUserTz.format('YYYY-MM-DD'), offset);
    for (const block of blocks) {
      if (!isScheduled(block, date)) continue;
      const start = atTimeInUserTz(date, `${block.startTime}:00`, timezone);
      const end = atTimeInUserTz(date, `${block.endTime}:00`, timezone);
      if (!start.isValid() || !end.isValid()) continue;
      const moments = [
        start.valueOf() - fiveMinutes,
        start.valueOf()
      ];
      if (isPending(logs, date, getId(block))) {
        moments.push(end.valueOf() - fiveMinutes);
      }
      for (const moment of moments) {
        if (moment > nowMs && (next === null || moment < next)) next = moment;
      }
    }
  }
  return next;
}

export async function withNotificationDispatchLock(callback) {
  const safeCallback = async () => {
    try {
      return await callback();
    } catch (error) {
      console.error('Could not process Chronos notifications', error);
      return false;
    }
  };
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    try {
      return await navigator.locks.request(
        'chronos:notification-dispatch',
        { ifAvailable: true },
        (lock) => lock ? safeCallback() : false
      );
    } catch (error) {
      console.error('Could not acquire the browser notification lock', error);
    }
  }

  let storage;
  try {
    storage = globalThis.localStorage;
  } catch (error) {
    console.error('Could not access notification dispatch storage', error);
    return false;
  }
  if (!storage) return false;
  if (fallbackDispatchRunning) return false;
  fallbackDispatchRunning = true;

  let claimed = false;
  try {
    try {
      if (typeof BroadcastChannel !== 'undefined' && !dispatchChannel) {
        dispatchChannel = new BroadcastChannel('chronos-notification-dispatch');
      }
    } catch (error) {
      console.error('Could not open the notification dispatch channel', error);
    }
    try {
      dispatchChannel?.postMessage({ type: 'claim', owner: dispatchOwner });
    } catch (error) {
      console.error('Could not broadcast the notification dispatch claim', error);
    }
    const now = Date.now();
    const stored = storage.getItem(dispatchLockKey);
    if (stored) {
      try {
        const existing = JSON.parse(stored);
        if (existing.expiresAt > now && existing.owner !== dispatchOwner) return false;
      } catch (error) {
        console.error('Could not read the notification dispatch lock', error);
        storage.removeItem(dispatchLockKey);
      }
    }
    storage.setItem(dispatchLockKey, JSON.stringify({
      owner: dispatchOwner,
      expiresAt: now + 5000
    }));
    claimed = true;
    await new Promise((resolve) => setTimeout(resolve, 50));
    const confirmed = JSON.parse(storage.getItem(dispatchLockKey) || 'null');
    if (confirmed?.owner !== dispatchOwner) return false;
    return await safeCallback();
  } catch (error) {
    console.error('Could not claim the notification dispatch lock', error);
    return claimed ? false : safeCallback();
  } finally {
    fallbackDispatchRunning = false;
    if (claimed) {
      try {
        const current = JSON.parse(storage.getItem(dispatchLockKey) || 'null');
        if (current?.owner === dispatchOwner) storage.removeItem(dispatchLockKey);
      } catch (error) {
        console.error('Could not release the notification dispatch lock', error);
      }
    }
  }
}
