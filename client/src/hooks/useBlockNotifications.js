import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { useDispatch, useSelector } from 'react-redux';
import { fetchBlocks } from '../features/blocks/blocksSlice.js';
import { fetchLogs } from '../features/logs/logsSlice.js';
import useNow from './useNow.js';
import { playBeep, primeAudio } from '../utils/beep.js';

const fiveMinutes = 5 * 60 * 1000;

function getNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

function timeOnDate(date, time) {
  const [hours, minutes] = time.split(':').map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) {
    return null;
  }
  return dayjs(date).hour(hours).minute(minutes).second(0).millisecond(0);
}

function getStoredNotifications(date) {
  const raw = localStorage.getItem(`notified:${date}`);
  if (!raw) {
    return new Set();
  }
  try {
    const saved = JSON.parse(raw);
    if (Array.isArray(saved) && saved.every((item) => typeof item === 'string')) {
      return new Set(saved);
    }
    localStorage.removeItem(`notified:${date}`);
    return new Set();
  } catch (error) {
    console.error('Could not read saved notification history', error);
    localStorage.removeItem(`notified:${date}`);
    return new Set();
  }
}

export default function useBlockNotifications() {
  const dispatch = useDispatch();
  const now = useNow();
  const { items: allBlocks } = useSelector((state) => state.blocks);
  const { items: allLogs } = useSelector((state) => state.logs);
  const taskSessions = useSelector((state) => state.sessions?.items || []);
  const today = now.format('YYYY-MM-DD');
  const weekday = now.day();
  const [permission, setPermission] = useState(getNotificationPermission);
  const [notificationQueue, setNotificationQueue] = useState([]);
  const firedRef = useRef({ date: null, entries: new Set() });
  const notificationIdRef = useRef(0);
  const blocksRequestedRef = useRef(false);
  const requestedLogDateRef = useRef(null);
  const taskStatusesRef = useRef(new Map());
  const blocks = useMemo(
    () => allBlocks
      .filter((block) => block.daysOfWeek?.includes(weekday))
      .slice()
      .sort((left, right) => left.startTime.localeCompare(right.startTime)),
    [allBlocks, weekday]
  );
  const logsByBlock = useMemo(
    () => new Map(
      allLogs
        .filter((log) => log.date === today)
        .map((log) => [String(log.block), log])
    ),
    [allLogs, today]
  );
  const queueNotification = useCallback((eventKey, message) => {
    const fired = firedRef.current.date === today
      ? firedRef.current.entries
      : new Set();
    if (fired.has(eventKey)) return;
    fired.add(eventKey);
    firedRef.current = { date: today, entries: fired };
    localStorage.setItem(`notified:${today}`, JSON.stringify([...fired]));

    if (permission === 'granted') {
      try {
        new window.Notification(message);
      } catch (error) {
        console.error('Could not display browser notification', error);
      }
    }

    notificationIdRef.current += 1;
    setNotificationQueue((current) => [
      ...current,
      { id: notificationIdRef.current, message }
    ]);
    playBeep();
  }, [permission, today]);

  useEffect(() => {
    if (blocksRequestedRef.current) {
      return;
    }
    blocksRequestedRef.current = true;
    dispatch(fetchBlocks());
  }, [dispatch]);

  useEffect(() => {
    if (requestedLogDateRef.current === today) {
      return;
    }
    requestedLogDateRef.current = today;
    dispatch(fetchLogs({ from: today, to: today }));
  }, [dispatch, today]);

  useEffect(() => {
    const previousKeys = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key?.startsWith('notified:') && key.slice('notified:'.length) < today) {
        previousKeys.push(key);
      }
    }
    previousKeys.forEach((key) => localStorage.removeItem(key));
    firedRef.current = { date: today, entries: getStoredNotifications(today) };
  }, [today]);

  useEffect(() => {
    const nowMs = now.valueOf();

    function notify(block, type, message) {
      const eventKey = `${String(block._id)}:${type}`;
      queueNotification(eventKey, message);
    }

    blocks.forEach((block) => {
      const start = timeOnDate(today, block.startTime);
      const end = timeOnDate(today, block.endTime);
      if (!start || !end) {
        return;
      }

      const startIn = start.valueOf() - nowMs;
      const endIn = end.valueOf() - nowMs;
      if (startIn > 0 && startIn <= fiveMinutes) {
        notify(block, 'start-5', `Starting in 5 minutes: ${block.title}`);
      }
      if (startIn <= 0 && endIn > 0) {
        notify(
          block,
          'start',
          block.type === 'flexible'
            ? `Pick your first task: ${block.title}`
            : `Time for ${block.title}`
        );
      }
      const log = logsByBlock.get(String(block._id));
      if ((!log || log.status === 'pending') && endIn > 0 && endIn <= fiveMinutes) {
        notify(block, 'end-5', `${block.title} ends in 5 minutes`);
      }
    });
  }, [blocks, logsByBlock, now, queueNotification, today]);

  useEffect(() => {
    const nextStatuses = new Map();
    for (const session of taskSessions) {
      const id = String(session._id);
      if (taskStatusesRef.current.get(id) === 'active' && session.status === 'done') {
        queueNotification(`session:${id}:task-end`, 'Pick your next task');
      }
      nextStatuses.set(id, session.status);
    }
    taskStatusesRef.current = nextStatuses;
  }, [queueNotification, taskSessions]);

  async function requestPermission() {
    if (!('Notification' in window)) {
      setPermission('unsupported');
      return;
    }
    primeAudio();
    try {
      const result = await window.Notification.requestPermission();
      setPermission(result);
    } catch (error) {
      console.error('Could not request notification permission', error);
      notificationIdRef.current += 1;
      setNotificationQueue((current) => [
        ...current,
        {
          id: notificationIdRef.current,
          message: 'Could not enable browser notifications.'
        }
      ]);
    }
  }

  function dismissNotification() {
    setNotificationQueue((current) => current.slice(1));
  }

  return {
    permission,
    requestPermission,
    currentNotification: notificationQueue[0] || null,
    dismissNotification
  };
}
