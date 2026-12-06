import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import DoneOutlinedIcon from '@mui/icons-material/DoneOutlined';
import SkipNextOutlinedIcon from '@mui/icons-material/SkipNextOutlined';
import UndoOutlinedIcon from '@mui/icons-material/UndoOutlined';
import { useEffect, useMemo } from 'react';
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
  LinearProgress,
  Skeleton,
  Snackbar,
  Stack,
  Typography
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
import PomodoroTimer from '../components/PomodoroTimer.jsx';
import useNow from '../hooks/useNow.js';
import { formatDuration, getBlockState, toMinutes } from '../utils/time.js';
import { isGoalComplete, sortGoals } from '../utils/goals.js';
import { formatTodoDate, sortTodos } from '../utils/todos.js';
import { getDailyQuote } from '../utils/quotes.js';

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
  const { permission, requestPermission } = useOutletContext();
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
  const today = now.format('YYYY-MM-DD');
  const weekday = now.day();
  const currentMinutes = now.hour() * 60 + now.minute() + now.second() / 60;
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

  useEffect(() => {
    dispatch(fetchTodos());
    dispatch(fetchGoals());
  }, [dispatch]);

  const doneCount = blocks.filter(
    (block) => logsByBlock.get(String(block._id))?.status === 'done'
  ).length;
  const completionPercent = blocks.length
    ? Math.round((doneCount / blocks.length) * 100)
    : 0;
  const currentBlock = blocks.find((block) => (
    toMinutes(block.startTime) <= currentMinutes
    && currentMinutes < toMinutes(block.endTime)
  ));
  const nextBlock = blocks.find((block) => toMinutes(block.startTime) > currentMinutes);
  const errorMessage = [
    blocksError && `Blocks: ${blocksError}`,
    logsError && `Logs: ${logsError}`,
    goalsError && `Goals: ${goalsError}`
  ].filter(Boolean).join(' ');
  const isLoading = blocksLoading || logsLoading;

  function updateLog(block, status) {
    const existingLog = logsByBlock.get(String(block._id));
    dispatch(setLog({
      date: today,
      block: block._id,
      status,
      note: existingLog?.note || ''
    }));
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
              {now.format('h:mm:ss A')}
            </Typography>
          </Box>
          {permission === 'default' && (
            <Button variant="outlined" onClick={requestPermission}>
              Enable notifications
            </Button>
          )}
          {permission === 'denied' && (
            <Typography variant="caption" color="text.secondary">
              Notifications are blocked in your browser settings.
            </Typography>
          )}
          {permission === 'unsupported' && (
            <Typography variant="caption" color="text.secondary">
              Browser notifications are not supported here.
            </Typography>
          )}
        </Stack>
      </Box>

      {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
      {isLoading ? (
        <LoadingView />
      ) : (
        <>
          <Card>
            <CardContent>
              <Stack spacing={1.5}>
                <Stack direction="row" justifyContent="space-between" alignItems="baseline">
                  <Typography variant="h6">Today&apos;s progress</Typography>
                  <Typography color="text.secondary">
                    {doneCount} of {blocks.length} blocks done ({completionPercent}%)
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
                    <Stack direction="row" justifyContent="space-between" spacing={2}>
                      <Typography variant="h6">{currentBlock.title}</Typography>
                      <Chip label={currentBlock.category || 'Uncategorized'} size="small" />
                    </Stack>
                    <Typography color="text.secondary">
                      {currentBlock.startTime}–{currentBlock.endTime}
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

            <Card>
              <CardContent>
                <Typography variant="overline" color="text.secondary">Next up</Typography>
                {nextBlock ? (
                  <Stack spacing={1.5} sx={{ mt: 1 }}>
                    <Stack direction="row" justifyContent="space-between" spacing={2}>
                      <Typography variant="h6">{nextBlock.title}</Typography>
                      <Chip label={nextBlock.category || 'Uncategorized'} size="small" />
                    </Stack>
                    <Typography color="text.secondary">
                      {nextBlock.startTime}–{nextBlock.endTime}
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

          <PomodoroTimer isStudy={currentBlock?.category === 'Study'} />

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
                  const status = getBlockState(block, log, now);
                  const isCurrent = (
                    toMinutes(block.startTime) <= currentMinutes
                    && currentMinutes < toMinutes(block.endTime)
                  );
                  const isFuture = toMinutes(block.startTime) > currentMinutes;
                  const logKey = `${today}:${String(block._id)}`;
                  const isSaving = Boolean(pendingByKey[logKey]);
                  const blockColor = block.color || '#8b9cff';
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
                        borderColor: isCurrent ? blockColor : 'divider',
                        borderLeft: `5px solid ${blockColor}`,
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
                            {block.startTime}–{block.endTime}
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
                              />
                            </Stack>
                          </Box>
                          {getStatusChip(status)}
                          <Stack direction="row" spacing={0.5}>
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
                  {getDailyQuote(now)}
                </Typography>
              </CardContent>
            </Card>
          </Box>
        </>
      )}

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
    </Stack>
  );
}
