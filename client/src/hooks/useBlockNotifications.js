import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchBlocks } from '../features/blocks/blocksSlice.js';
import { fetchLogs } from '../features/logs/logsSlice.js';
import { fetchSessions } from '../features/sessions/sessionsSlice.js';
import useNow from './useNow.js';
import { playBeep, primeAudio } from '../utils/beep.js';
import {
  computeDueNotifications,
  deliverNotificationBatch,
  formatMissedNotification,
  getNextNotificationAt,
  splitDueNotifications,
  withNotificationDispatchLock
} from '../utils/notifications.js';
import {
  cleanupStorage,
  readFiredNotifications,
  saveFiredNotifications
} from '../utils/notificationStorage.js';
import { addDays, nowInUserTz, todayStr } from '../utils/time.js';
import { getUserTimezone } from '../utils/userTimezone.js';

const catchUpWindowMs = 2 * 60 * 1000;

function getNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

function flashDocumentTitle() {
  if (typeof document === 'undefined') return;
  const originalTitle = document.title;
  let visible = true;
  let flashes = 0;
  const intervalId = setInterval(() => {
    document.title = visible ? 'Chronos needs you' : originalTitle;
    visible = !visible;
    flashes += 1;
    if (flashes >= 6) {
      clearInterval(intervalId);
      document.title = originalTitle;
    }
  }, 600);
}

export default function useBlockNotifications({
  pushActive = false,
  permissionOverride,
  requestPermission: requestPermissionOverride
} = {}) {
  const dispatch = useDispatch();
  const timezone = useSelector(getUserTimezone);
  const now = useNow();
  const today = todayStr(timezone, now);
  const yesterday = useMemo(() => addDays(today, -1), [today]);
  const { items: blocks } = useSelector((state) => state.blocks);
  const { items: allLogs } = useSelector((state) => state.logs);
  const taskSessions = useSelector((state) => state.sessions?.items || []);
  const [localPermission, setLocalPermission] = useState(getNotificationPermission);
  const permission = permissionOverride || localPermission;
  const [notificationQueue, setNotificationQueue] = useState([]);
  const [logsReady, setLogsReady] = useState(false);
  const [sessionsReady, setSessionsReady] = useState(false);
  const notificationIdRef = useRef(0);
  const blocksRequestedRef = useRef(false);
  const requestedDataKeyRef = useRef(null);
  const memoryFiredRef = useRef({});

  const sessionData = useMemo(() => ({
    logs: allLogs.filter((log) => log.date === today || log.date === yesterday),
    taskSessions: taskSessions.filter(
      (session) => session.date === today || session.date === yesterday
    )
  }), [allLogs, taskSessions, today, yesterday]);

  const enqueueInApp = useCallback((message) => {
    notificationIdRef.current += 1;
    setNotificationQueue((current) => [
      ...current.slice(-49),
      { id: notificationIdRef.current, message }
    ]);
  }, []);

  const deliverInApp = useCallback((message) => {
    enqueueInApp(message);
    playBeep();
    if (permission === 'denied') flashDocumentTitle();
  }, [enqueueInApp, permission]);

  const processDueNotifications = useCallback(async () => {
    const current = nowInUserTz(timezone);
    await withNotificationDispatchLock(async () => {
      const currentDate = todayStr(timezone, current);
      const previousDate = addDays(currentDate, -1);
      const stored = readFiredNotifications({ today: currentDate, timezone });
      const fired = { ...stored };
      for (const date of [previousDate, currentDate]) {
        if (memoryFiredRef.current[date]) {
          fired[date] = { ...fired[date], ...memoryFiredRef.current[date] };
        }
      }
      const due = computeDueNotifications({
        blocks,
        sessions: sessionData,
        nowInUserTz: current,
        fired
      }).filter((notification) => (
        (notification.type !== 'end-5' || logsReady)
        && (notification.type !== 'pick-next' || sessionsReady)
      ));
      if (due.length === 0) return false;

      const nowMs = current.valueOf();
      const { recent, missed } = splitDueNotifications(due, nowMs, catchUpWindowMs);
      for (const notification of due) {
        fired[notification.date] ||= {};
        fired[notification.date][notification.key] = nowMs;
      }
      memoryFiredRef.current = {
        [previousDate]: fired[previousDate] || {},
        [currentDate]: fired[currentDate] || {}
      };
      saveFiredNotifications(fired, {
        today: todayStr(timezone, current),
        timezone,
        now: nowMs
      });

      if (recent.length > 0) {
        await deliverNotificationBatch({
          notifications: recent,
            permission: pushActive ? 'push-active' : permission,
          onInApp: deliverInApp
        });
      }
      if (missed.length > 0) {
        deliverInApp(formatMissedNotification(missed));
      }
      return true;
    });
  }, [blocks, deliverInApp, logsReady, permission, pushActive, sessionData, sessionsReady, timezone]);

  useEffect(() => {
    if (blocksRequestedRef.current) return;
    blocksRequestedRef.current = true;
    dispatch(fetchBlocks());
  }, [dispatch]);

  useEffect(() => {
    cleanupStorage({ today, timezone });
  }, [today, timezone]);

  useEffect(() => {
    const requestKey = `${timezone}:${yesterday}:${today}`;
    if (requestedDataKeyRef.current === requestKey) return;
    requestedDataKeyRef.current = requestKey;
    setLogsReady(false);
    setSessionsReady(false);
    dispatch(fetchLogs({ from: yesterday, to: today }))
      .unwrap()
      .then(() => setLogsReady(true))
      .catch((error) => console.error('Could not load block logs for notifications', error));
    dispatch(fetchSessions({ from: yesterday, to: today }))
      .unwrap()
      .then(() => setSessionsReady(true))
      .catch((error) => console.error('Could not load task sessions for notifications', error));
  }, [dispatch, today, timezone, yesterday]);

  useEffect(() => {
    let timeoutId;
    const run = () => {
      void processDueNotifications();
      clearTimeout(timeoutId);
      const current = nowInUserTz(timezone);
      const next = getNextNotificationAt({
        blocks,
        sessions: sessionData,
        nowInUserTz: current
      });
      if (next !== null) {
        timeoutId = setTimeout(
          run,
          Math.max(0, next - current.valueOf() + 10)
        );
      }
    };
    const intervalId = setInterval(run, 30_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') run();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', run);
    window.addEventListener('pageshow', run);
    window.addEventListener('online', run);
    run();

    return () => {
      clearTimeout(timeoutId);
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', run);
      window.removeEventListener('pageshow', run);
      window.removeEventListener('online', run);
    };
  }, [blocks, processDueNotifications, sessionData, today, timezone]);

  useEffect(() => {
    const refreshPermission = () => setLocalPermission(getNotificationPermission());
    window.addEventListener('focus', refreshPermission);
    document.addEventListener('visibilitychange', refreshPermission);
    return () => {
      window.removeEventListener('focus', refreshPermission);
      document.removeEventListener('visibilitychange', refreshPermission);
    };
  }, []);

  const requestPermission = useCallback(async () => {
    if (!('Notification' in window)) {
      setLocalPermission('unsupported');
      return 'unsupported';
    }
    primeAudio();
    try {
      const result = await window.Notification.requestPermission();
      setLocalPermission(result);
      return result;
    } catch (error) {
      console.error('Could not request notification permission', error);
      enqueueInApp('Could not enable browser notifications.');
      return 'denied';
    }
  }, [enqueueInApp]);

  const sendTestNotification = useCallback(async () => {
    const test = {
      blockId: 'test',
      type: 'test',
      message: 'This is a Chronos test notification.'
    };
    await deliverNotificationBatch({
      notifications: [test],
      permission,
      onInApp: deliverInApp
    });
  }, [deliverInApp, permission, pushActive]);

  const dismissNotification = useCallback(() => {
    setNotificationQueue((current) => current.slice(1));
  }, []);

  return {
    permission,
    supported: permission !== 'unsupported',
    requestPermission: requestPermissionOverride || requestPermission,
    sendTestNotification,
    currentNotification: notificationQueue[0] || null,
    dismissNotification
  };
}
