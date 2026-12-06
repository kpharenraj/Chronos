import { useEffect, useRef, useState } from 'react';
import dayjs from 'dayjs';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Snackbar,
  Stack,
  Typography
} from '@mui/material';
import useNow from '../hooks/useNow.js';
import { playBeep, primeAudio } from '../utils/beep.js';

const focusLength = 25 * 60;
const breakLength = 5 * 60;

function formatClock(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
}

function sendCompletionNotification(message) {
  if (!('Notification' in window) || window.Notification.permission !== 'granted') {
    return;
  }
  try {
    new window.Notification('Chronos Pomodoro', { body: message });
  } catch (error) {
    console.error('Could not display Pomodoro notification', error);
  }
}

export default function PomodoroTimer({ isStudy }) {
  const now = useNow();
  const today = now.format('YYYY-MM-DD');
  const [mode, setMode] = useState('focus');
  const [remaining, setRemaining] = useState(focusLength);
  const [endAt, setEndAt] = useState(null);
  const [sessions, setSessions] = useState(0);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const lastCompletedEndRef = useRef(null);

  useEffect(() => {
    const storedCount = Number(localStorage.getItem(`pomodoro:${today}`));
    setSessions(Number.isFinite(storedCount) ? storedCount : 0);
  }, [today]);

  useEffect(() => {
    if (endAt === null) {
      return undefined;
    }

    function updateTimer() {
      const nextRemaining = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setRemaining(nextRemaining);
      if (nextRemaining !== 0 || lastCompletedEndRef.current === endAt) {
        return;
      }

      lastCompletedEndRef.current = endAt;
      setEndAt(null);
      const focusEnded = mode === 'focus';
      const nextMode = focusEnded ? 'break' : 'focus';
      const message = focusEnded
        ? 'Focus session complete. Time for a break.'
        : 'Break complete. Ready to focus again.';
      setMode(nextMode);
      setRemaining(focusEnded ? breakLength : focusLength);
      setSnackbarMessage(message);
      sendCompletionNotification(message);
      playBeep();

      if (focusEnded) {
        const completionDate = dayjs().format('YYYY-MM-DD');
        const storageKey = `pomodoro:${completionDate}`;
        const nextCount = (Number(localStorage.getItem(storageKey)) || 0) + 1;
        localStorage.setItem(storageKey, String(nextCount));
        if (completionDate === today) {
          setSessions(nextCount);
        }
      }
    }

    updateTimer();
    const intervalId = setInterval(updateTimer, 1000);
    return () => clearInterval(intervalId);
  }, [endAt, mode, today]);

  function startTimer() {
    primeAudio();
    setEndAt(Date.now() + remaining * 1000);
  }

  function pauseTimer() {
    if (endAt === null) {
      return;
    }
    setRemaining(Math.max(0, Math.ceil((endAt - Date.now()) / 1000)));
    setEndAt(null);
  }

  function resetTimer() {
    setEndAt(null);
    setMode('focus');
    setRemaining(focusLength);
  }

  if (!isStudy) {
    return (
      <Typography variant="caption" color="text.secondary">
        Focus timer available during Study blocks
      </Typography>
    );
  }

  const duration = mode === 'focus' ? focusLength : breakLength;
  const displayedRemaining = endAt === null
    ? remaining
    : Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
  const progress = Math.min(100, Math.max(
    0,
    ((duration - displayedRemaining) / duration) * 100
  ));

  return (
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
                {mode === 'focus' ? 'Focus' : 'Break'}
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
              <CircularProgress
                variant="determinate"
                value={progress}
                size={168}
                thickness={3}
                aria-label="Pomodoro progress"
                sx={{ position: 'absolute', left: 0 }}
              />
              <Box
                sx={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Typography
                  variant="h3"
                  component="span"
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatClock(displayedRemaining)}
                </Typography>
              </Box>
            </Box>
            <Stack direction="row" spacing={1}>
              {endAt === null ? (
                <Button variant="contained" onClick={startTimer}>Start</Button>
              ) : (
                <Button variant="contained" onClick={pauseTimer}>Pause</Button>
              )}
              <Button variant="outlined" onClick={resetTimer}>Reset</Button>
            </Stack>
            <Typography variant="body2" color="text.secondary">
              Sessions today: {sessions}
            </Typography>
          </Stack>
        </CardContent>
      </Card>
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
    </>
  );
}
