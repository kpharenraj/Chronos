import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { createPortal } from 'react-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Skeleton,
  Snackbar,
  Stack,
  Typography
} from '@mui/material';
import useTimeFormat from '../hooks/useTimeFormat.js';
import useServerNow from '../hooks/useServerNow.js';
import { fetchPomodoroCounts, recordPomodoroSession } from '../features/pomodoro/pomodoroSlice.js';
import { getUserTimezone } from '../utils/userTimezone.js';
import { formatTime } from '../utils/timeFormat.js';
import { nowInUserTz, todayStr } from '../utils/time.js';
import { playBeep, primeAudio } from '../utils/beep.js';
import {
  getServerClockOffset,
  resyncServerClock,
  serverNow
} from '../utils/serverClock.js';

const focusLengthMs = 25 * 60 * 1000;
const breakLengthMs = 5 * 60 * 1000;
const clockRefreshMs = 250;
const completionGraceMs = 2 * 60 * 1000;

let stateListeners = new Set();
let broadcastChannel;

function initialTimerState() {
  return {
    phase: 'focus',
    status: 'idle',
    endsAt: null,
    remainingMs: focusLengthMs,
    cycleId: null,
    startedAt: null
  };
}

function isTimerState(value) {
  return value
    && ['focus', 'break'].includes(value.phase)
    && ['idle', 'running', 'paused'].includes(value.status)
    && (value.endsAt === null || Number.isFinite(value.endsAt))
    && Number.isFinite(value.remainingMs)
    && (value.cycleId === null || typeof value.cycleId === 'string');
}

function loadTimerState(key) {
  try {
    const stored = localStorage.getItem(key);
    if (!stored) return initialTimerState();
    const parsed = JSON.parse(stored);
    if (isTimerState(parsed)) return parsed;
    console.error('Stored Pomodoro state is invalid');
    localStorage.removeItem(key);
  } catch (error) {
    console.error('Could not restore Pomodoro state', error);
  }
  return initialTimerState();
}

function subscribeToTimerState(listener) {
  stateListeners.add(listener);
  if (!broadcastChannel && typeof BroadcastChannel !== 'undefined') {
    broadcastChannel = new BroadcastChannel('chronos-pomodoro-state');
    broadcastChannel.addEventListener('message', (event) => {
      for (const subscriber of stateListeners) {
        subscriber(event.data);
      }
    });
  }
  return () => {
    stateListeners.delete(listener);
    if (stateListeners.size === 0 && broadcastChannel) {
      broadcastChannel.close();
      broadcastChannel = undefined;
    }
  };
}

function publishTimerState(key, state) {
  localStorage.setItem(key, JSON.stringify(state));
  const message = { key, state };
  broadcastChannel?.postMessage(message);
  for (const listener of stateListeners) {
    listener(message);
  }
}

async function claimCompletion(key) {
  const claim = () => {
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, new Date().toISOString());
    return true;
  };
  const locks = navigator.locks;
  if (locks?.request) {
    return locks.request(key, claim);
  }
  return claim();
}

function formatClock(remainingMs) {
  const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function sendCompletionNotification(message, tag) {
  if (!('Notification' in window) || window.Notification.permission !== 'granted') {
    return;
  }

  const fallback = () => {
    try {
      new window.Notification('Chronos Pomodoro', { body: message, tag });
    } catch (error) {
      console.error('Could not display Pomodoro notification', error);
    }
  };
  if (!('serviceWorker' in navigator)) {
    fallback();
    return;
  }
  void navigator.serviceWorker.getRegistration().then((registration) => {
    if (typeof registration?.showNotification === 'function') {
      return registration.showNotification('Chronos Pomodoro', { body: message, tag });
    }
    fallback();
    return undefined;
  }).catch((error) => {
    console.error('Could not use the service worker for a Pomodoro notification', error);
    fallback();
  });
}

function getCycleId(userId, now) {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `${userId}-${Math.trunc(now)}-${Math.random().toString(36).slice(2)}`;
}

export default function PomodoroTimer({ isStudy, portalTargetId }) {
  const dispatch = useDispatch();
  const timezone = useSelector(getUserTimezone);
  const userId = useSelector((state) => state.auth.data?._id);
  const timeFormat = useTimeFormat();
  const clockNow = useServerNow(clockRefreshMs);
  const clockOffset = getServerClockOffset();
  const counts = useSelector((state) => state.pomodoro?.counts || {});
  const countError = useSelector((state) => state.pomodoro?.error);
  const saveError = useSelector((state) => state.pomodoro?.saveError);
  const userKey = userId ? String(userId) : 'unavailable-user';
  const storageKey = `chronos:pomodoro:${userKey}`;
  const [timerState, setTimerState] = useState(initialTimerState);
  const timerStateRef = useRef(timerState);
  const [hydratedKey, setHydratedKey] = useState(null);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [timerError, setTimerError] = useState('');
  const [portalTarget, setPortalTarget] = useState(null);
  const completionInFlightRef = useRef(new Set());
  const completionFailedRef = useRef(new Set());
  const restoredExpiredRef = useRef(new Set());
  const restoredAtMountRef = useRef(null);
  const lastTickRef = useRef(null);
  const completionHandlerRef = useRef(null);
  const hydrated = hydratedKey === storageKey;
  const today = clockNow === null ? null : todayStr(timezone, new Date(clockNow));
  const sessionsToday = today ? Number(counts[today]) || 0 : 0;
  const isReady = clockNow !== null && hydrated;
  const remainingMs = timerState.status === 'running' && clockNow !== null
    ? Math.max(0, timerState.endsAt - clockNow)
    : timerState.remainingMs;
  const displayedRemaining = isReady ? formatClock(remainingMs) : null;
  const phaseDuration = timerState.phase === 'focus' ? focusLengthMs : breakLengthMs;
  const progress = isReady
    ? Math.min(100, Math.max(0, ((phaseDuration - remainingMs) / phaseDuration) * 100))
    : 0;

  const todayRange = useMemo(() => (
    today ? { from: today, to: today } : null
  ), [today]);

  useEffect(() => {
    if (!userId) return;
    const restored = loadTimerState(storageKey);
    restoredAtMountRef.current = restored;
    timerStateRef.current = restored;
    setTimerState(restored);
    setHydratedKey(storageKey);
  }, [storageKey, userId]);

  useEffect(() => {
    if (!portalTargetId) return undefined;
    const findTarget = () => {
      setPortalTarget(document.getElementById(portalTargetId));
    };
    findTarget();
    const observer = new MutationObserver(findTarget);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [portalTargetId]);

  useEffect(() => {
    if (clockNow === null || !hydrated || !restoredAtMountRef.current) return;
    const restored = restoredAtMountRef.current;
    restoredAtMountRef.current = null;
    if (restored.status === 'running' && restored.endsAt <= clockNow) {
      restoredExpiredRef.current.add(`${restored.cycleId}:${restored.phase}`);
    }
  }, [clockNow, hydrated]);

  useEffect(() => {
    if (!todayRange || !isReady) return;
    dispatch(fetchPomodoroCounts(todayRange));
  }, [dispatch, isReady, todayRange]);

  const updateTimerState = useCallback((nextState) => {
    timerStateRef.current = nextState;
    setTimerState(nextState);
    try {
      publishTimerState(storageKey, nextState);
      setTimerError('');
    } catch (error) {
      console.error('Could not persist Pomodoro state', error);
      setTimerError('Could not save the timer state on this device.');
    }
  }, [storageKey]);

  useEffect(() => {
    function receiveState(message) {
      if (message?.key !== storageKey || !isTimerState(message.state)) return;
      const previous = timerStateRef.current;
      timerStateRef.current = message.state;
      setTimerState(message.state);
      if (
        previous.status === 'running'
        && previous.phase === 'focus'
        && message.state.status === 'idle'
        && message.state.phase === 'break'
        && todayRange
      ) {
        dispatch(fetchPomodoroCounts(todayRange));
      }
    }
    function receiveStorage(event) {
      if (event.key !== storageKey || !event.newValue) return;
      try {
        receiveState({ key: event.key, state: JSON.parse(event.newValue) });
      } catch (error) {
        console.error('Could not read synchronized Pomodoro state', error);
      }
    }
    const unsubscribe = subscribeToTimerState(receiveState);
    window.addEventListener('storage', receiveStorage);
    return () => {
      unsubscribe();
      window.removeEventListener('storage', receiveStorage);
    };
  }, [dispatch, storageKey, todayRange]);

  const processCompletion = useCallback(async () => {
    const current = timerStateRef.current;
    const now = serverNow();
    if (
      now === null
      || current.status !== 'running'
      || current.endsAt === null
      || now < current.endsAt
      || !current.cycleId
    ) {
      return;
    }

    const completionId = `${current.cycleId}:${current.phase}`;
    if (
      completionInFlightRef.current.has(completionId)
      || completionFailedRef.current.has(completionId)
    ) {
      return;
    }
    completionInFlightRef.current.add(completionId);
    const guardKey = `chronos:pomodoro:completed:${userKey}:${completionId}`;

    try {
      if (current.phase === 'focus') {
        try {
          await dispatch(recordPomodoroSession({
            cycleId: current.cycleId,
            startedAt: current.startedAt,
            endedAt: new Date(current.endsAt).toISOString(),
            minutes: 25
          })).unwrap();
        } catch (error) {
          localStorage.removeItem(guardKey);
          completionFailedRef.current.add(completionId);
          setTimerError(typeof error === 'string' ? error : 'Could not save the completed focus session.');
          return;
        }
      }

      const claimed = await claimCompletion(guardKey);
      if (!claimed) {
        const sharedState = loadTimerState(storageKey);
        if (sharedState.status !== 'running' || sharedState.endsAt > now) {
          timerStateRef.current = sharedState;
          setTimerState(sharedState);
        }
        return;
      }

      const lateBy = Math.max(0, now - current.endsAt);
      const restoredAfterEnd = restoredExpiredRef.current.has(completionId);
      const completedWhileAway = lateBy > completionGraceMs || restoredAfterEnd;
      const finishedAt = formatTime(
        nowInUserTz(timezone, new Date(current.endsAt)).format('HH:mm'),
        timeFormat
      );
      const message = current.phase === 'focus'
        ? completedWhileAway
          ? `Focus session finished at ${finishedAt}`
          : 'Focus session complete. Time for a break.'
        : 'Break complete. Ready to focus again.';
      const nextState = current.phase === 'focus'
        ? {
          phase: 'break',
          status: 'idle',
          endsAt: null,
          remainingMs: breakLengthMs,
          cycleId: current.cycleId,
          startedAt: null
        }
        : initialTimerState();
      updateTimerState(nextState);
      if (current.phase === 'focus' && todayRange) {
        dispatch(fetchPomodoroCounts(todayRange));
      }
      if (!completedWhileAway || lateBy <= completionGraceMs) {
        sendCompletionNotification(message, `pomodoro-${completionId}`);
      }
      playBeep();
      setSnackbarMessage(message);
    } catch (error) {
      console.error('Could not complete the Pomodoro cycle', error);
      setTimerError('Could not complete the Pomodoro cycle. The timer will retry after resynchronizing.');
      completionFailedRef.current.add(completionId);
    } finally {
      completionInFlightRef.current.delete(completionId);
    }
  }, [dispatch, storageKey, timeFormat, todayRange, updateTimerState, userKey, timezone]);

  completionHandlerRef.current = processCompletion;

  useEffect(() => {
    if (clockNow === null) return;
    if (lastTickRef.current !== null && Math.abs(clockNow - lastTickRef.current) > 2000) {
      void resyncServerClock();
    }
    lastTickRef.current = clockNow;
  }, [clockNow]);

  useEffect(() => {
    if (timerState.status !== 'running' || clockNow === null) return;
    let worker;
    let fallbackTimer;
    const delayMs = Math.max(0, timerState.endsAt - clockNow);
    const onComplete = () => {
      const latestNow = serverNow();
      if (latestNow !== null && latestNow >= timerState.endsAt) {
        void completionHandlerRef.current?.();
      } else if (worker) {
        worker.postMessage({ delayMs: Math.max(0, timerState.endsAt - (latestNow || clockNow)) });
      }
    };
    if (typeof Worker !== 'undefined') {
      try {
        worker = new Worker(new URL('../workers/timerWorker.js', import.meta.url), {
          type: 'module'
        });
        worker.addEventListener('message', onComplete);
        worker.postMessage({ delayMs });
      } catch (error) {
        console.error('Could not start the Pomodoro timer worker', error);
      }
    }
    if (!worker) {
      fallbackTimer = window.setTimeout(onComplete, delayMs);
    }
    return () => {
      worker?.terminate();
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
    };
  }, [clockOffset, clockNow === null, timerState.endsAt, timerState.status]);

  useEffect(() => {
    if (!isReady || timerState.status !== 'running') return;
    const titleBeforeTimer = document.title;
    document.title = `${displayedRemaining} · Chronos`;
    return () => {
      document.title = titleBeforeTimer;
    };
  }, [displayedRemaining, isReady, timerState.status]);

  useEffect(() => {
    if (!isReady || timerState.status !== 'running' || remainingMs > 0) return;
    void processCompletion();
  }, [isReady, processCompletion, remainingMs, timerState.status]);

  useEffect(() => {
    function resyncAndCheck() {
      const current = timerStateRef.current;
      completionFailedRef.current.delete(`${current.cycleId}:${current.phase}`);
      void resyncServerClock().then(() => completionHandlerRef.current?.());
    }
    window.addEventListener('focus', resyncAndCheck);
    window.addEventListener('pageshow', resyncAndCheck);
    window.addEventListener('online', resyncAndCheck);
    document.addEventListener('visibilitychange', resyncAndCheck);
    return () => {
      window.removeEventListener('focus', resyncAndCheck);
      window.removeEventListener('pageshow', resyncAndCheck);
      window.removeEventListener('online', resyncAndCheck);
      document.removeEventListener('visibilitychange', resyncAndCheck);
    };
  }, []);

  function startOrResume() {
    if (!isReady) return;
    primeAudio();
    const current = timerStateRef.current;
    const now = serverNow();
    if (now === null) return;
    const isNewFocusCycle = current.status === 'idle'
      && current.phase === 'focus'
      && !current.cycleId;
    updateTimerState({
      ...current,
      status: 'running',
      endsAt: now + current.remainingMs,
      remainingMs: current.remainingMs,
      cycleId: current.cycleId || getCycleId(userKey, now),
      startedAt: current.startedAt || (isNewFocusCycle ? new Date(now).toISOString() : null)
    });
  }

  function pauseTimer() {
    const current = timerStateRef.current;
    const now = serverNow();
    if (current.status !== 'running' || now === null) return;
    updateTimerState({
      ...current,
      status: 'paused',
      endsAt: null,
      remainingMs: Math.max(0, current.endsAt - now)
    });
  }

  function resetTimer() {
    completionFailedRef.current.clear();
    updateTimerState(initialTimerState());
  }

  const snackbar = (
    <Snackbar
      open={Boolean(snackbarMessage)}
      autoHideDuration={6000}
      onClose={() => setSnackbarMessage('')}
    >
      <Alert
        severity="success"
        variant="filled"
        onClose={() => setSnackbarMessage('')}
      >
        {snackbarMessage}
      </Alert>
    </Snackbar>
  );
  if (!isStudy) {
    return snackbarMessage ? snackbar : null;
  }

  const timerCard = (
    <>
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2} alignItems="center">
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="center"
              sx={{ width: '100%' }}
            >
              <Typography variant="h6">Pomodoro</Typography>
              <Typography variant="body2" color="text.secondary">
                {timerState.phase === 'focus' ? 'Focus' : 'Break'}
              </Typography>
            </Stack>
            <Box sx={{ position: 'relative', display: 'inline-flex' }}>
              <CircularProgress
                variant="determinate"
                value={100}
                size={168}
                thickness={3}
                sx={{ color: 'action.hover' }}
              />
              {isReady ? (
                <CircularProgress
                  variant="determinate"
                  value={progress}
                  size={168}
                  thickness={3}
                  aria-label="Pomodoro progress"
                  sx={{ position: 'absolute', left: 0 }}
                />
              ) : (
                <Skeleton
                  variant="circular"
                  width={168}
                  height={168}
                  aria-label="Loading timer"
                  sx={{ position: 'absolute', left: 0 }}
                />
              )}
              <Box
                sx={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {isReady ? (
                  <Typography
                    variant="h3"
                    component="span"
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {displayedRemaining}
                  </Typography>
                ) : (
                  <Skeleton width={120} height={48} aria-label="Loading countdown" />
                )}
              </Box>
            </Box>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1}
              sx={{ width: { xs: '100%', sm: 'auto' } }}
            >
              {timerState.status === 'running' ? (
                <Button
                  fullWidth
                  variant="contained"
                  onClick={pauseTimer}
                  disabled={!isReady}
                >
                  Pause
                </Button>
              ) : (
                <Button
                  fullWidth
                  variant="contained"
                  onClick={startOrResume}
                  disabled={!isReady}
                >
                  {timerState.status === 'paused' ? 'Resume' : 'Start'}
                </Button>
              )}
              <Button fullWidth variant="outlined" onClick={resetTimer}>Reset</Button>
            </Stack>
            <Typography variant="body2" color="text.secondary">
              Sessions today: {sessionsToday}
            </Typography>
            {timerError && <Alert severity="error">{timerError}</Alert>}
            {countError && <Alert severity="error">{countError}</Alert>}
            {saveError && <Alert severity="error">{saveError}</Alert>}
          </Stack>
        </CardContent>
      </Card>
      {snackbar}
    </>
  );
  if (!portalTargetId) return timerCard;
  return portalTarget ? createPortal(timerCard, portalTarget) : null;
}
