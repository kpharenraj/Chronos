import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import DoneOutlinedIcon from '@mui/icons-material/DoneOutlined';
import SkipNextOutlinedIcon from '@mui/icons-material/SkipNextOutlined';
import UndoOutlinedIcon from '@mui/icons-material/UndoOutlined';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Skeleton,
  Snackbar,
  Stack,
  TextField,
  Typography,
  useTheme
} from '@mui/material';
import {
  clearMutationError as clearTodoMutationError,
  fetchTodos,
  toggleTodo
} from '../features/todos/todosSlice.js';
import {
  changeProgress,
  clearMutationError as clearGoalMutationError,
  fetchGoals
} from '../features/goals/goalsSlice.js';
import {
  clearMutationError,
  setLog
} from '../features/logs/logsSlice.js';
import TaskPickerDialog from '../components/TaskPickerDialog.jsx';
import TemplateChooser from '../components/TemplateChooser.jsx';
import useNow from '../hooks/useNow.js';
import {
  formatDuration,
  getBlockState,
  minutesNow,
  todayStr,
  toMinutes,
  weekdayOf
} from '../utils/time.js';
import { getUserTimezone } from '../utils/userTimezone.js';
import useTimeFormat from '../hooks/useTimeFormat.js';
import { formatRange } from '../utils/timeFormat.js';
import { isGoalComplete, sortGoals } from '../utils/goals.js';
import { formatTodoDate, sortTodos } from '../utils/todos.js';
import { getDailyQuote } from '../utils/quotes.js';
import { primeAudio } from '../utils/beep.js';
import {
  clearSessionMutationError,
  completeSession,
  fetchSessions,
  pauseSession,
  resumeSession,
  skipSession,
  startSession
} from '../features/sessions/sessionsSlice.js';
import { getSessionRemainingSeconds } from '../features/sessions/sessionUtils.js';
import useServerNow from '../hooks/useServerNow.js';
import { BLOCK_COLOR_SWATCHES } from '../constants/blockColors.js';
import { getBlockColorStyle } from '../utils/blockColorStyle.js';
import ResponsiveDialog from '../components/ResponsiveDialog.jsx';

function getTaskSession(blockId, taskId, sessions, date) {
  return sessions.find((session) => (
    session.date === date
    && String(session.block) === String(blockId)
    && String(session.taskId) === String(taskId)
  ));
}

function getFlexibleProgress(block, sessions, date) {
  const tasks = block.tasks || [];
  const plannedMinutes = tasks.reduce((total, task) => total + Number(task.minutes || 0), 0);
  const completedMinutes = tasks.reduce((total, task) => (
    total + (getTaskSession(block._id, task._id, sessions, date)?.status === 'done'
      ? Number(task.minutes || 0)
      : 0)
  ), 0);
  return {
    plannedMinutes,
    completedMinutes,
    progress: plannedMinutes ? Math.min(1, completedMinutes / plannedMinutes) : 0
  };
}

function getFlexibleBlockState(block, log, sessions, date, now) {
  const progress = getFlexibleProgress(block, sessions, date);
  if (progress.progress >= 1) return 'done';
  if (log?.status === 'skipped') return 'skipped';
  const currentMinutes = now.hour() * 60 + now.minute() + now.second() / 60;
  const start = toMinutes(block.startTime);
  const end = toMinutes(block.endTime);
  if (currentMinutes >= start && currentMinutes < end) return 'current';
  return currentMinutes >= end ? 'missed' : 'upcoming';
}

function getTaskTimelineStatus(session, blockEnded) {
  if (session?.status === 'done') return 'Done';
  if (session?.status === 'skipped') return 'Skipped';
  if (blockEnded) return 'Missed';
  if (session?.status === 'active') return 'In progress';
  if (session?.status === 'paused') return 'Paused';
  return 'Pending';
}

function getTaskStatusColor(status) {
  if (status === 'Done') return 'success';
  if (status === 'Missed') return 'error';
  if (status === 'In progress') return 'primary';
  if (status === 'Skipped') return 'default';
  return 'default';
}

function formatTaskClock(totalSeconds) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remaining = seconds % 60;
  const formattedMinutes = String(minutes).padStart(2, '0');
  const formattedSeconds = String(remaining).padStart(2, '0');
  return hours > 0
    ? `${hours}:${formattedMinutes}:${formattedSeconds}`
    : `${formattedMinutes}:${formattedSeconds}`;
}

function getStatusChip(state) {
  if (state === 'done') {
    return (
      <Chip
        icon={<CheckCircleOutlineIcon />}
        label="Done"
        color="success"
        size="small"
      />
    );
  }
  if (state === 'skipped') {
    return <Chip label="Skipped" size="small" sx={{ bgcolor: 'action.selected' }} />;
  }
  if (state === 'missed') {
    return <Chip label="Missed" color="error" size="small" />;
  }
  if (state === 'current') {
    return <Chip label="Now" color="primary" size="small" />;
  }
  return <Chip label="Pending" variant="outlined" size="small" />;
}

function LoadingView() {
  return (
    <Stack spacing={2.5}>
      <Box>
        <Skeleton width={260} height={44} />
        <Skeleton width={140} />
      </Box>
      <Skeleton variant="rounded" height={112} />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
        <Skeleton variant="rounded" height={180} />
        <Skeleton variant="rounded" height={180} />
      </Box>
      <Skeleton variant="rounded" height={240} />
    </Stack>
  );
}

export default function Today() {
  const dispatch = useDispatch();
  const theme = useTheme();
  const { permission, requestPermission } = useOutletContext();
  const timezone = useSelector(getUserTimezone);
  const timeFormat = useTimeFormat();
  const now = useNow();
  const { items: allBlocks, loading: blocksLoading, error: blocksError } = useSelector(
    (state) => state.blocks
  );
  const {
    items: logs,
    loading: logsLoading,
    error: logsError,
    mutationError,
    pendingByKey
  } = useSelector((state) => state.logs);
  const {
    items: sessions,
    loading: sessionsLoading,
    error: sessionsError,
    mutationError: sessionMutationError,
    mutationLoading: sessionMutationLoading
  } = useSelector((state) => state.sessions);
  const {
    items: todos,
    loading: todosLoading,
    mutationError: todoMutationError,
    pendingById: pendingTodoById
  } = useSelector((state) => state.todos);
  const {
    items: goals,
    loading: goalsLoading,
    error: goalsError,
    mutationError: goalMutationError,
    pendingById: pendingGoalById
  } = useSelector((state) => state.goals);
  const timerNowMs = useServerNow(250);
  const [suppressPicker, setSuppressPicker] = useState(false);
  const [skipTarget, setSkipTarget] = useState(null);
  const [skipReason, setSkipReason] = useState('');
  const completionRequestedRef = useRef(null);
  const today = todayStr(timezone, now);
  const weekday = weekdayOf(today);
  const currentMinutes = minutesNow(timezone, now);
  const blocks = useMemo(
    () => allBlocks
      .filter((block) => block.daysOfWeek?.includes(weekday))
      .slice()
      .sort((left, right) => toMinutes(left.startTime) - toMinutes(right.startTime)),
    [allBlocks, weekday]
  );
  const topTodos = useMemo(
    () => sortTodos(todos.filter((todo) => !todo.done)).slice(0, 3),
    [todos]
  );
  const dailyGoals = useMemo(
    () => sortGoals(goals.filter((goal) => (
      goal.type === 'daily' && !isGoalComplete(goal)
    ))),
    [goals]
  );
  const logsByBlock = useMemo(
    () => new Map(
      logs
        .filter((log) => log.date === today)
        .map((log) => [String(log.block), log])
    ),
    [logs, today]
  );
  const currentBlock = blocks.find((block) => (
    toMinutes(block.startTime) <= currentMinutes
    && currentMinutes < toMinutes(block.endTime)
  ));
  const nextBlock = blocks.find((block) => toMinutes(block.startTime) > currentMinutes);
  const currentBlockColor = currentBlock
    ? getBlockColorStyle(currentBlock.color || BLOCK_COLOR_SWATCHES[0].value, theme)
    : null;
  const nextBlockColor = nextBlock
    ? getBlockColorStyle(nextBlock.color || BLOCK_COLOR_SWATCHES[0].value, theme)
    : null;

  useEffect(() => {
    dispatch(fetchTodos());
    dispatch(fetchGoals());
  }, [dispatch, timezone]);

  useEffect(() => {
    dispatch(fetchSessions({ from: today, to: today }));
  }, [dispatch, today, timezone]);

  useEffect(() => {
    setSuppressPicker(false);
  }, [currentBlock?._id, today]);

  const todaySessions = sessions.filter((session) => session.date === today);
  const currentBlockSessions = currentBlock
    ? todaySessions.filter((session) => String(session.block) === String(currentBlock._id))
    : [];
  const activeSession = currentBlockSessions.find((session) => session.status === 'active');
  const pausedSession = currentBlockSessions
    .filter((session) => session.status === 'paused')
    .sort((left, right) => String(right.updatedAt || '').localeCompare(String(left.updatedAt || '')))[0];
  const displaySession = activeSession || (suppressPicker ? pausedSession : null);
  const remainingTasks = currentBlock?.type === 'flexible'
    ? (currentBlock.tasks || []).filter((task) => {
      const session = getTaskSession(currentBlock._id, task._id, todaySessions, today);
      return !['done', 'skipped'].includes(session?.status);
    })
    : [];
  const pickerOpen = Boolean(
    currentBlock?.type === 'flexible'
    && remainingTasks.length > 0
    && !activeSession
    && !suppressPicker
    && !sessionsLoading
  );
  const remainingSeconds = displaySession
    ? getSessionRemainingSeconds(displaySession, timerNowMs)
    : 0;

  useEffect(() => {
    if (!activeSession || remainingSeconds === null || remainingSeconds > 0
      || completionRequestedRef.current === activeSession._id) {
      return;
    }
    completionRequestedRef.current = activeSession._id;
    dispatch(completeSession({ id: activeSession._id }))
      .unwrap()
      .then(() => setSuppressPicker(false))
      .catch(() => {});
  }, [activeSession, dispatch, remainingSeconds]);

  const blockProgressValues = blocks.map((block) => (
    block.type === 'flexible'
      ? getFlexibleProgress(block, todaySessions, today).progress
      : logsByBlock.get(String(block._id))?.status === 'done' ? 1 : 0
  ));
  const progressTotal = blockProgressValues.reduce((total, value) => total + value, 0);
  const doneCount = blockProgressValues.filter((progress) => progress >= 1).length;
  const completionPercent = blocks.length
    ? Math.round((progressTotal / blocks.length) * 100)
    : 0;
  const errorMessage = [
    blocksError && `Blocks: ${blocksError}`,
    logsError && `Logs: ${logsError}`,
    goalsError && `Goals: ${goalsError}`,
    sessionsError && `Task sessions: ${sessionsError}`
  ].filter(Boolean).join(' ');
  const isLoading = blocksLoading || logsLoading || sessionsLoading;

  function updateLog(block, status) {
    const existingLog = logsByBlock.get(String(block._id));
    dispatch(setLog({
      date: today,
      block: block._id,
      status,
      note: existingLog?.note || ''
    }));
  }

  async function handleChooseTask(task) {
    primeAudio();
    try {
      await dispatch(startSession({
        date: today,
        block: currentBlock._id,
        taskId: task._id
      })).unwrap();
      setSuppressPicker(false);
    } catch {
      // The session slice exposes the server error.
    }
  }

  async function handleSkipPickerTask(task, reason) {
    try {
      const started = await dispatch(startSession({
        date: today,
        block: currentBlock._id,
        taskId: task._id
      })).unwrap();
      await dispatch(skipSession({ id: started._id, reason })).unwrap();
      setSuppressPicker(false);
    } catch {
      // The session slice exposes the server error.
    }
  }

  async function handlePauseResume() {
    if (!displaySession) return;
    try {
      if (displaySession.status === 'active') {
        await dispatch(pauseSession({ id: displaySession._id })).unwrap();
        setSuppressPicker(true);
      } else {
        await dispatch(resumeSession({ id: displaySession._id })).unwrap();
        setSuppressPicker(false);
      }
    } catch {
      // The session slice exposes the server error.
    }
  }

  async function handleCompleteTask() {
    if (!displaySession) return;
    try {
      await dispatch(completeSession({ id: displaySession._id })).unwrap();
      setSuppressPicker(false);
    } catch {
      // The session slice exposes the server error.
    }
  }

  async function handleSkipTask() {
    if (!displaySession || !skipReason.trim()) return;
    try {
      await dispatch(skipSession({
        id: displaySession._id,
        reason: skipReason.trim()
      })).unwrap();
      setSkipTarget(null);
      setSkipReason('');
      setSuppressPicker(false);
    } catch {
      // The session slice exposes the server error.
    }
  }

  return (
    <Stack spacing={3}>
      <Box>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ sm: 'center' }}
          spacing={1}
        >
          <Box>
            <Typography variant="h4" component="h1" fontWeight={700}>
              {now.format('dddd, D MMMM YYYY')}
            </Typography>
            <Typography variant="h6" color="text.secondary" aria-live="polite">
              {now.format(timeFormat === '12h' ? 'h:mm:ss A' : 'HH:mm:ss')}
            </Typography>
          </Box>
          {permission === 'default' && (
            <Stack spacing={0.5} alignItems={{ xs: 'flex-start', sm: 'flex-end' }}>
              <Typography variant="caption" color="text.secondary">
                Allow notifications for block reminders.
              </Typography>
              <Button variant="outlined" onClick={requestPermission}>
                Enable notifications
              </Button>
            </Stack>
          )}
          {permission === 'denied' && (
            <Alert severity="warning" sx={{ maxWidth: 360 }}>
              Notifications are blocked. Open this site&apos;s browser settings and
              allow notifications. Chronos cannot prompt again.
            </Alert>
          )}
          {permission === 'unsupported' && (
            <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 300 }}>
              Browser notifications are unavailable; in-app alerts and sounds are
              still active.
            </Typography>
          )}
        </Stack>
      </Box>

      {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
      {!isLoading && allBlocks.length === 0 && <TemplateChooser />}
      {isLoading ? (
        <LoadingView />
      ) : (
        <>
          <Card
            sx={currentBlockColor ? {
              color: currentBlockColor.text,
              bgcolor: currentBlockColor.background,
              borderColor: currentBlockColor.border
            } : undefined}
          >
            <CardContent>
              <Stack spacing={1.5}>
                <Stack direction="row" justifyContent="space-between" alignItems="baseline">
                  <Typography variant="h6">Today&apos;s progress</Typography>
                  <Typography color="text.secondary">
                    {doneCount} blocks fully done · {completionPercent}% weighted progress
                  </Typography>
                </Stack>
                <LinearProgress variant="determinate" value={completionPercent} />
              </Stack>
            </CardContent>
          </Card>

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
            <Card>
              <CardContent>
                <Typography variant="overline" color="text.secondary">Now</Typography>
                {currentBlock ? (
                  <Stack spacing={1.5} sx={{ mt: 1 }}>
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      justifyContent="space-between"
                      alignItems={{ xs: 'flex-start', sm: 'center' }}
                      spacing={1}
                    >
                      <Typography
                        variant="h6"
                        sx={{ color: currentBlockColor.text, minWidth: 0, overflowWrap: 'anywhere' }}
                      >
                        {currentBlock.title}
                      </Typography>
                      <Chip
                        label={currentBlock.category || 'Uncategorized'}
                        size="small"
                        sx={{
                          color: currentBlockColor.text,
                          bgcolor: currentBlockColor.background,
                          borderColor: currentBlockColor.border
                        }}
                      />
                    </Stack>
                    <Typography sx={{ color: currentBlockColor.text, opacity: 0.9 }}>
                      {formatRange(currentBlock.startTime, currentBlock.endTime, timeFormat)}
                    </Typography>
                    <Typography>
                      {formatDuration(Math.ceil(toMinutes(currentBlock.endTime) - currentMinutes))} left
                    </Typography>
                    <LinearProgress
                      variant="determinate"
                      value={Math.min(100, Math.max(
                        0,
                        ((currentMinutes - toMinutes(currentBlock.startTime))
                          / (toMinutes(currentBlock.endTime) - toMinutes(currentBlock.startTime))) * 100
                      ))}
                    />
                  </Stack>
                ) : (
                  <Typography variant="h5" sx={{ mt: 1 }}>Free time</Typography>
                )}
              </CardContent>
            </Card>

            <Card
              sx={nextBlockColor ? {
                color: nextBlockColor.text,
                bgcolor: nextBlockColor.background,
                borderColor: nextBlockColor.border
              } : undefined}
            >
              <CardContent>
                <Typography variant="overline" color="text.secondary">Next up</Typography>
                {nextBlock ? (
                  <Stack spacing={1.5} sx={{ mt: 1 }}>
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      justifyContent="space-between"
                      alignItems={{ xs: 'flex-start', sm: 'center' }}
                      spacing={1}
                    >
                      <Typography
                        variant="h6"
                        sx={{ color: nextBlockColor.text, minWidth: 0, overflowWrap: 'anywhere' }}
                      >
                        {nextBlock.title}
                      </Typography>
                      <Chip
                        label={nextBlock.category || 'Uncategorized'}
                        size="small"
                        sx={{
                          color: nextBlockColor.text,
                          bgcolor: nextBlockColor.background,
                          borderColor: nextBlockColor.border
                        }}
                      />
                    </Stack>
                    <Typography sx={{ color: nextBlockColor.text, opacity: 0.9 }}>
                      {formatRange(nextBlock.startTime, nextBlock.endTime, timeFormat)}
                    </Typography>
                    <Typography>
                      starts in {formatDuration(Math.ceil(toMinutes(nextBlock.startTime) - currentMinutes))}
                    </Typography>
                  </Stack>
                ) : (
                  <Typography variant="h6" sx={{ mt: 1 }}>
                    No upcoming blocks
                  </Typography>
                )}
              </CardContent>
            </Card>
          </Box>

          {currentBlock?.type === 'flexible' && (() => {
            const progress = getFlexibleProgress(currentBlock, todaySessions, today);
            return (
              <Card variant="outlined">
                <CardContent>
                  <Stack spacing={1.5}>
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      justifyContent="space-between"
                      alignItems={{ xs: 'flex-start', sm: 'baseline' }}
                      spacing={0.5}
                    >
                      <Typography variant="h6">Task pool progress</Typography>
                      <Typography color="text.secondary">
                        {progress.completedMinutes} / {progress.plannedMinutes} min done
                      </Typography>
                    </Stack>
                    <Stack
                      direction="row"
                      role="img"
                      aria-label="Segmented task progress"
                      sx={{ height: 12, overflow: 'hidden', borderRadius: 6, bgcolor: 'action.hover' }}
                    >
                      {(currentBlock.tasks || []).map((task) => {
                        const taskSession = getTaskSession(
                          currentBlock._id,
                          task._id,
                          todaySessions,
                          today
                        );
                        const status = taskSession?.status;
                        const color = status === 'done'
                          ? 'success.main'
                          : status === 'active'
                            ? 'primary.main'
                            : status === 'skipped'
                              ? 'text.disabled'
                              : 'divider';
                        return (
                          <Box
                            key={task._id}
                            title={`${task.title}: ${task.minutes} min`}
                            sx={{
                              flex: `${task.minutes} 1 0%`,
                              bgcolor: color,
                              borderRight: 1,
                              borderColor: 'background.paper'
                            }}
                          />
                        );
                      })}
                    </Stack>
                    <Stack spacing={0.75}>
                      {(currentBlock.tasks || []).map((task) => {
                        const taskSession = getTaskSession(
                          currentBlock._id,
                          task._id,
                          todaySessions,
                          today
                        );
                        const blockEnded = currentMinutes >= toMinutes(currentBlock.endTime);
                        const status = getTaskTimelineStatus(taskSession, blockEnded);
                        return (
                          <Stack
                            key={task._id}
                            direction="row"
                            justifyContent="space-between"
                            alignItems="center"
                            spacing={1}
                          >
                            <Typography>{task.title} · {task.minutes} min</Typography>
                            <Chip
                              label={status}
                              color={getTaskStatusColor(status)}
                              size="small"
                              variant={status === 'Pending' || status === 'Paused' ? 'outlined' : 'filled'}
                            />
                          </Stack>
                        );
                      })}
                    </Stack>
                  </Stack>
                </CardContent>
              </Card>
            );
          })()}

          {displaySession && (
            <Card variant="outlined" aria-label="Active task card">
              <CardContent>
                <Stack spacing={2} alignItems="center">
                  <Typography variant="overline" color="text.secondary">
                    {displaySession.status === 'active' ? 'Active task' : 'Paused task'}
                  </Typography>
                  <Typography variant="h5" fontWeight={700} textAlign="center">
                    {displaySession.taskTitle}
                  </Typography>
                  <Typography
                    variant="h2"
                    aria-label="Task time remaining"
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {remainingSeconds === null
                      ? <Skeleton width={180} aria-label="Loading task timer" />
                      : formatTaskClock(remainingSeconds)}
                  </Typography>
                  <LinearProgress
                    variant="determinate"
                    sx={{ width: '100%', maxWidth: 420 }}
                    value={Math.min(100, Math.max(
                      0,
                      ((displaySession.plannedMinutes * 60 - (remainingSeconds ?? 0))
                        / (displaySession.plannedMinutes * 60)) * 100
                    ))}
                  />
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={1}
                    flexWrap="wrap"
                    justifyContent="center"
                    sx={{ width: { xs: '100%', sm: 'auto' } }}
                  >
                    <Button
                      fullWidth
                      variant="contained"
                      disabled={sessionMutationLoading}
                      onClick={handlePauseResume}
                    >
                      {displaySession.status === 'active' ? 'Pause' : 'Resume'}
                    </Button>
                    <Button
                      fullWidth
                      variant="outlined"
                      disabled={sessionMutationLoading}
                      onClick={handleCompleteTask}
                    >
                      Done early
                    </Button>
                    <Button
                      fullWidth
                      color="warning"
                      disabled={sessionMutationLoading}
                      onClick={() => {
                        setSkipTarget(displaySession);
                        setSkipReason('');
                      }}
                    >
                      Skip
                    </Button>
                  </Stack>
                </Stack>
              </CardContent>
            </Card>
          )}

          <Box id="pomodoro-timer-slot" />

          <Box>
            <Typography variant="h5" component="h2" fontWeight={650} sx={{ mb: 2 }}>
              Today&apos;s timeline
            </Typography>
            {blocks.length === 0 ? (
              <Card>
                <CardContent>
                  <Typography color="text.secondary">
                    No blocks are scheduled for today.
                  </Typography>
                </CardContent>
              </Card>
            ) : (
              <Stack spacing={1.5}>
                {blocks.map((block) => {
                  const log = logsByBlock.get(String(block._id));
                  const blockSessions = todaySessions.filter(
                    (session) => String(session.block) === String(block._id)
                  );
                  const status = block.type === 'flexible'
                    ? getFlexibleBlockState(block, log, todaySessions, today, now)
                    : getBlockState(block, log, now);
                  const isCurrent = (
                    toMinutes(block.startTime) <= currentMinutes
                    && currentMinutes < toMinutes(block.endTime)
                  );
                  const isFuture = toMinutes(block.startTime) > currentMinutes;
                  const logKey = `${today}:${String(block._id)}`;
                  const isSaving = Boolean(pendingByKey[logKey]);
                  const blockColor = getBlockColorStyle(
                    block.color || BLOCK_COLOR_SWATCHES[0].value,
                    theme
                  );
                  const blockEnded = currentMinutes >= toMinutes(block.endTime);
                  const unfinishedTasks = block.type === 'flexible'
                    ? (block.tasks || []).filter((task) => !['done', 'skipped'].includes(
                      getTaskSession(block._id, task._id, todaySessions, today)?.status
                    ))
                    : [];
                  const textColor = status === 'done'
                    ? 'text.disabled'
                    : status === 'skipped'
                      ? 'text.secondary'
                      : 'text.primary';

                  return (
                    <Card
                      key={block._id}
                      variant="outlined"
                      sx={{
                        border: 1,
                        borderColor: isCurrent ? blockColor.border : 'divider',
                        borderLeft: `5px solid ${blockColor.background}`,
                        bgcolor: isCurrent ? 'action.hover' : 'background.paper'
                      }}
                    >
                      <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                        <Stack
                          direction={{ xs: 'column', sm: 'row' }}
                          spacing={1.5}
                          alignItems={{ sm: 'center' }}
                        >
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{ minWidth: 105, fontVariantNumeric: 'tabular-nums' }}
                          >
                            {formatRange(block.startTime, block.endTime, timeFormat)}
                          </Typography>
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Stack
                              direction={{ xs: 'column', sm: 'row' }}
                              spacing={1}
                              alignItems={{ sm: 'center' }}
                            >
                              <Typography
                                fontWeight={600}
                                color={textColor}
                                sx={{ textDecoration: status === 'done' ? 'line-through' : 'none' }}
                              >
                                {block.title}
                              </Typography>
                              <Chip
                                label={block.category || 'Uncategorized'}
                                size="small"
                                variant="outlined"
                                sx={{
                                  color: blockColor.text,
                                  bgcolor: blockColor.background,
                                  borderColor: blockColor.border
                                }}
                              />
                              {block.type === 'flexible' && (
                                <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
                                  {(block.tasks || []).map((task) => {
                                    const session = getTaskSession(
                                      block._id,
                                      task._id,
                                      blockSessions,
                                      today
                                    );
                                    const taskStatus = getTaskTimelineStatus(session, blockEnded);
                                    return (
                                      <Chip
                                        key={task._id}
                                        label={`${task.title} · ${task.minutes}m · ${taskStatus}`}
                                        size="small"
                                        color={getTaskStatusColor(taskStatus)}
                                        variant="outlined"
                                      />
                                    );
                                  })}
                                </Stack>
                              )}
                            </Stack>
                          </Box>
                          {block.type === 'flexible' && blockEnded && unfinishedTasks.length > 0 && (
                            <Alert severity="warning" sx={{ width: '100%' }}>
                              Unfinished tasks: {unfinishedTasks.map((task) => task.title).join(', ')}
                            </Alert>
                          )}
                          {getStatusChip(status)}
                          <Stack
                            direction="row"
                            spacing={0.5}
                            useFlexGap
                            flexWrap="wrap"
                            sx={{ minWidth: 0 }}
                          >
                            <Button
                              size="small"
                              startIcon={<DoneOutlinedIcon />}
                              disabled={isFuture || isSaving}
                              onClick={() => updateLog(block, 'done')}
                            >
                              Done
                            </Button>
                            <Button
                              size="small"
                              startIcon={<SkipNextOutlinedIcon />}
                              disabled={isFuture || isSaving}
                              onClick={() => updateLog(block, 'skipped')}
                            >
                              Skip
                            </Button>
                            {log && log.status !== 'pending' && (
                              <Button
                                size="small"
                                startIcon={<UndoOutlinedIcon />}
                                disabled={isFuture || isSaving}
                                onClick={() => updateLog(block, 'pending')}
                              >
                                Undo
                              </Button>
                            )}
                          </Stack>
                        </Stack>
                      </CardContent>
                    </Card>
                  );
                })}
              </Stack>
            )}
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
              gap: 2
            }}
          >
            <Card variant="outlined">
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="h6">Top todos</Typography>
                  <Button component={Link} to="/todos" size="small">View all</Button>
                </Stack>
                {todosLoading ? (
                  <Stack spacing={1} sx={{ mt: 1 }}>
                    <Skeleton height={36} />
                    <Skeleton height={36} />
                    <Skeleton height={36} />
                  </Stack>
                ) : topTodos.length === 0 ? (
                  <Typography color="text.secondary" sx={{ mt: 1 }}>
                    No pending todos
                  </Typography>
                ) : (
                  <Stack spacing={0.5} sx={{ mt: 1 }}>
                    {topTodos.map((todo) => (
                      <Stack
                        key={todo._id}
                        direction="row"
                        alignItems="center"
                        spacing={1}
                      >
                        <Checkbox
                          size="small"
                          checked={Boolean(todo.done)}
                          disabled={Boolean(pendingTodoById[String(todo._id)])}
                          onChange={(event) => dispatch(toggleTodo({
                            id: todo._id,
                            done: event.target.checked
                          }))}
                          inputProps={{ 'aria-label': `Mark ${todo.title} done` }}
                        />
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Typography sx={{ overflowWrap: 'anywhere' }}>
                            {todo.title}
                          </Typography>
                          {todo.dueDate && (
                            <Typography variant="caption" color="text.secondary">
                              Due {formatTodoDate(todo.dueDate)}
                            </Typography>
                          )}
                        </Box>
                        <Chip
                          label={todo.priority || 'medium'}
                          color={{
                            high: 'error',
                            medium: 'warning',
                            low: 'success'
                          }[todo.priority] || 'warning'}
                          size="small"
                        />
                      </Stack>
                    ))}
                  </Stack>
                )}
              </CardContent>
            </Card>
            <Card variant="outlined">
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="h6">Goals</Typography>
                  <Button component={Link} to="/goals" size="small">View all</Button>
                </Stack>
                {goalsLoading ? (
                  <Stack spacing={1} sx={{ mt: 1 }}>
                    <Skeleton height={36} />
                    <Skeleton height={36} />
                  </Stack>
                ) : dailyGoals.length === 0 ? (
                  <Typography color="text.secondary" sx={{ mt: 1 }}>
                    No daily goals
                  </Typography>
                ) : (
                  <Stack spacing={1} sx={{ mt: 1 }}>
                    {dailyGoals.map((goal) => {
                      const progress = Number(goal.progress) || 0;
                      const isChanging = Boolean(pendingGoalById[String(goal._id)]);
                      return (
                        <Stack
                          key={goal._id}
                          direction="row"
                          alignItems="center"
                          spacing={0.5}
                        >
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography sx={{ overflowWrap: 'anywhere' }}>
                              {goal.title}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {progress} / {goal.target}{goal.unit ? ` ${goal.unit}` : ''}
                            </Typography>
                          </Box>
                          <Button
                            size="small"
                            aria-label={`Decrease ${goal.title} progress by 1`}
                            onClick={() => dispatch(changeProgress({
                              id: goal._id,
                              delta: -1
                            }))}
                            disabled={progress <= 0 || isChanging}
                          >
                            -1
                          </Button>
                          <Button
                            size="small"
                            aria-label={`Increase ${goal.title} progress by 1`}
                            onClick={() => dispatch(changeProgress({
                              id: goal._id,
                              delta: 1
                            }))}
                            disabled={isChanging}
                          >
                            +1
                          </Button>
                        </Stack>
                      );
                    })}
                  </Stack>
                )}
              </CardContent>
            </Card>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="h6">Quote</Typography>
                <Typography color="text.secondary" sx={{ mt: 1 }}>
                  {getDailyQuote(today)}
                </Typography>
              </CardContent>
            </Card>
          </Box>
        </>
      )}

      <TaskPickerDialog
        open={pickerOpen}
        blockTitle={currentBlock?.title || ''}
        tasks={remainingTasks}
        busy={sessionMutationLoading}
        onChoose={handleChooseTask}
        onSkip={handleSkipPickerTask}
      />

      <ResponsiveDialog
        open={Boolean(skipTarget)}
        onClose={() => {
          if (!sessionMutationLoading) setSkipTarget(null);
        }}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Skip {skipTarget?.taskTitle}?</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            label="Reason"
            value={skipReason}
            onChange={(event) => setSkipReason(event.target.value)}
            multiline
            minRows={2}
            fullWidth
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => setSkipTarget(null)}
            disabled={sessionMutationLoading}
          >
            Cancel
          </Button>
          <Button
            color="warning"
            variant="contained"
            onClick={handleSkipTask}
            disabled={sessionMutationLoading || !skipReason.trim()}
          >
            Record skip
          </Button>
        </DialogActions>
      </ResponsiveDialog>

      <Snackbar
        open={Boolean(mutationError)}
        autoHideDuration={6000}
        onClose={() => dispatch(clearMutationError())}
      >
        <Alert
          severity="error"
          variant="filled"
          onClose={() => dispatch(clearMutationError())}
        >
          {mutationError}
        </Alert>
      </Snackbar>
      <Snackbar
        open={Boolean(todoMutationError)}
        autoHideDuration={6000}
        onClose={() => dispatch(clearTodoMutationError())}
      >
        <Alert
          severity="error"
          variant="filled"
          onClose={() => dispatch(clearTodoMutationError())}
        >
          {todoMutationError}
        </Alert>
      </Snackbar>
      <Snackbar
        open={Boolean(goalMutationError)}
        autoHideDuration={6000}
        onClose={() => dispatch(clearGoalMutationError())}
      >
        <Alert
          severity="error"
          variant="filled"
          onClose={() => dispatch(clearGoalMutationError())}
        >
          {goalMutationError}
        </Alert>
      </Snackbar>
      <Snackbar
        open={Boolean(sessionMutationError)}
        autoHideDuration={6000}
        onClose={() => dispatch(clearSessionMutationError())}
      >
        <Alert
          severity="error"
          variant="filled"
          onClose={() => dispatch(clearSessionMutationError())}
        >
          {sessionMutationError}
        </Alert>
      </Snackbar>
    </Stack>
  );
}
