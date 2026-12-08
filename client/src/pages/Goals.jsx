import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import RemoveIcon from '@mui/icons-material/Remove';
import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Fab,
  IconButton,
  LinearProgress,
  MenuItem,
  Paper,
  Skeleton,
  Snackbar,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography
} from '@mui/material';
import {
  addGoal,
  changeProgress,
  clearMutationError,
  deleteGoal,
  fetchGoals,
  updateGoal
} from '../features/goals/goalsSlice.js';
import {
  getDefaultGoalDeadline,
  getGoalDate,
  getGoalDeadlineStatus,
  isGoalComplete,
  sortGoals
} from '../utils/goals.js';
import useNow from '../hooks/useNow.js';
import { getUserTimezone } from '../utils/userTimezone.js';
import { todayStr } from '../utils/time.js';
import ResponsiveDialog from '../components/ResponsiveDialog.jsx';

const goalTypes = ['daily', 'weekly', 'monthly'];
function emptyForm(today) {
  return {
    title: '',
    type: 'daily',
    target: '1',
    unit: '',
    deadline: getDefaultGoalDeadline('daily', today)
  };
}

function getFilteredGoals(goals, filter) {
  return filter === 'all' ? goals : goals.filter((goal) => goal.type === filter);
}

function getEmptyMessage(filter) {
  return {
    all: 'No goals yet. Add a goal to get started.',
    daily: 'No daily goals yet.',
    weekly: 'No weekly goals yet.',
    monthly: 'No monthly goals yet.'
  }[filter];
}

export default function Goals() {
  const dispatch = useDispatch();
  const timezone = useSelector(getUserTimezone);
  const now = useNow();
  const {
    items,
    loading,
    error,
    mutationError,
    pendingById
  } = useSelector((state) => state.goals);
  const [filter, setFilter] = useState('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState(() => emptyForm(todayStr(timezone, now)));
  const [deadlineTouched, setDeadlineTouched] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const today = todayStr(timezone, now);

  useEffect(() => {
    dispatch(fetchGoals());
  }, [dispatch, timezone]);

  const counts = useMemo(() => ({
    all: items.length,
    daily: items.filter((goal) => goal.type === 'daily').length,
    weekly: items.filter((goal) => goal.type === 'weekly').length,
    monthly: items.filter((goal) => goal.type === 'monthly').length
  }), [items]);

  const visibleGoals = useMemo(
    () => sortGoals(getFilteredGoals(items, filter)),
    [items, filter]
  );

  function openAddDialog() {
    setEditingGoal(null);
    setForm(emptyForm(today));
    setDeadlineTouched(false);
    setFieldErrors({});
    setEditorOpen(true);
  }

  function openEditDialog(goal) {
    setEditingGoal(goal);
    setForm({
      title: goal.title,
      type: goal.type || 'daily',
      target: String(goal.target),
      unit: goal.unit || '',
      deadline: getGoalDate(goal.deadline) || ''
    });
    setDeadlineTouched(Boolean(goal.deadline));
    setFieldErrors({});
    setEditorOpen(true);
  }

  function updateField(field, value) {
    setForm((current) => {
      if (field === 'type') {
        return {
          ...current,
          type: value,
          deadline: deadlineTouched
            ? current.deadline
            : getDefaultGoalDeadline(value, today)
        };
      }
      return { ...current, [field]: value };
    });
    if (field === 'deadline') {
      setDeadlineTouched(true);
    }
    if (field === 'title' || field === 'target') {
      setFieldErrors((current) => ({ ...current, [field]: '' }));
    }
  }

  async function handleSave(event) {
    event.preventDefault();
    const errors = {};
    const title = form.title.trim();
    const target = Number(form.target);
    if (!title) {
      errors.title = 'Title is required';
    }
    if (!Number.isInteger(target) || target < 1) {
      errors.target = 'Target must be an integer greater than 0';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const data = {
      title,
      type: form.type,
      target,
      unit: form.unit.trim(),
      deadline: form.deadline || null
    };
    setBusy(true);
    const result = editingGoal
      ? await dispatch(updateGoal({ id: editingGoal._id, data }))
      : await dispatch(addGoal(data));
    setBusy(false);
    if (editingGoal ? updateGoal.fulfilled.match(result) : addGoal.fulfilled.match(result)) {
      setEditorOpen(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) {
      return;
    }

    setBusy(true);
    const result = await dispatch(deleteGoal(deleteTarget._id));
    setBusy(false);
    if (deleteGoal.fulfilled.match(result)) {
      setDeleteTarget(null);
    }
  }

  const filters = ['all', ...goalTypes];

  return (
    <Stack spacing={3} sx={{ minWidth: 0 }}>
      <Box>
        <Typography variant="h4" component="h1" fontWeight={700}>Goals</Typography>
        <Typography color="text.secondary">Set targets and track your progress.</Typography>
      </Box>

      {error && <Alert severity="error">{error}</Alert>}
      {mutationError && (
        <Snackbar
          open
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
      )}

      <Tabs
        value={filter}
        onChange={(_, value) => setFilter(value)}
        variant="scrollable"
        scrollButtons="auto"
        aria-label="Goal filters"
      >
        {filters.map((name) => (
          <Tab
            key={name}
            value={name}
            label={(
              <Badge badgeContent={counts[name]} color="primary" showZero sx={{ mr: 1.5 }}>
                <Box sx={{ pr: 1 }}>{name[0].toUpperCase() + name.slice(1)}</Box>
              </Badge>
            )}
          />
        ))}
      </Tabs>

      {loading ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} variant="rounded" height={210} />
          ))}
        </Box>
      ) : visibleGoals.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="text.secondary">{getEmptyMessage(filter)}</Typography>
        </Paper>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
          {visibleGoals.map((goal) => {
            const completed = isGoalComplete(goal);
            const progress = Number(goal.progress) || 0;
            const target = Number(goal.target);
            const progressPercent = target > 0
              ? Math.min(100, Math.max(0, (progress / target) * 100))
              : 0;
            const deadlineStatus = getGoalDeadlineStatus(goal, today);
            const isChanging = Boolean(pendingById[String(goal._id)]);
            return (
              <Card
                key={goal._id}
                variant="outlined"
                sx={{ opacity: completed ? 0.72 : 1 }}
              >
                <CardContent>
                  <Stack spacing={2}>
                    <Stack direction="row" alignItems="flex-start" spacing={1}>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography
                          variant="h6"
                          component="h2"
                          sx={{
                            overflowWrap: 'anywhere',
                            color: completed ? 'text.secondary' : 'text.primary'
                          }}
                        >
                          {goal.title}
                        </Typography>
                        <Stack direction="row" spacing={0.75} sx={{ mt: 0.75 }}>
                          <Chip
                            label={goal.type || 'daily'}
                            size="small"
                            variant="outlined"
                          />
                          {completed && <Chip label="Completed" color="success" size="small" />}
                        </Stack>
                      </Box>
                      <IconButton
                        aria-label={`Edit ${goal.title}`}
                        onClick={() => openEditDialog(goal)}
                        size="small"
                      >
                        <EditOutlinedIcon fontSize="small" />
                      </IconButton>
                      <IconButton
                        aria-label={`Delete ${goal.title}`}
                        onClick={() => setDeleteTarget(goal)}
                        size="small"
                      >
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Stack>

                    <Box>
                      <Stack
                        direction={{ xs: 'column', sm: 'row' }}
                        justifyContent="space-between"
                        sx={{ mb: 1, minWidth: 0 }}
                      >
                        <Typography variant="body2" color="text.secondary">
                          {progress} / {target}{goal.unit ? ` ${goal.unit}` : ''}
                        </Typography>
                        {deadlineStatus && (
                          <Typography
                            variant="body2"
                            color={deadlineStatus.overdue ? 'error.main' : 'text.secondary'}
                          >
                            {deadlineStatus.label}
                          </Typography>
                        )}
                      </Stack>
                      <LinearProgress variant="determinate" value={progressPercent} />
                    </Box>

                    <Stack direction="row" alignItems="center" justifyContent="space-between">
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <IconButton
                          aria-label={`Decrease ${goal.title} progress`}
                          onClick={() => dispatch(changeProgress({ id: goal._id, delta: -1 }))}
                          disabled={progress <= 0 || isChanging}
                          size="small"
                        >
                          <RemoveIcon />
                        </IconButton>
                        <IconButton
                          aria-label={`Increase ${goal.title} progress`}
                          onClick={() => dispatch(changeProgress({ id: goal._id, delta: 1 }))}
                          disabled={isChanging}
                          size="small"
                        >
                          <AddIcon />
                        </IconButton>
                      </Stack>
                    </Stack>
                  </Stack>
                </CardContent>
              </Card>
            );
          })}
        </Box>
      )}

      <Fab
        color="primary"
        aria-label="Add goal"
        onClick={openAddDialog}
        sx={{
          position: 'fixed',
          right: { xs: 16, sm: 32 },
          bottom: {
            xs: 'calc(var(--bottom-nav-height) + env(safe-area-inset-bottom) + 16px)',
            md: 32
          }
        }}
      >
        <AddIcon />
      </Fab>

      <ResponsiveDialog
        open={editorOpen}
        onClose={() => {
          if (!busy) setEditorOpen(false);
        }}
        fullWidth
        maxWidth="sm"
      >
        <Box component="form" onSubmit={handleSave} noValidate>
          <DialogTitle>{editingGoal ? 'Edit goal' : 'Add goal'}</DialogTitle>
          <DialogContent>
            <Stack spacing={2.5} sx={{ pt: 1 }}>
              <TextField
                autoFocus
                required
                fullWidth
                label="Title"
                value={form.title}
                onChange={(event) => updateField('title', event.target.value)}
                error={Boolean(fieldErrors.title)}
                helperText={fieldErrors.title || ' '}
              />
              <TextField
                select
                fullWidth
                label="Type"
                value={form.type}
                onChange={(event) => updateField('type', event.target.value)}
              >
                {goalTypes.map((type) => (
                  <MenuItem key={type} value={type}>
                    {type[0].toUpperCase() + type.slice(1)}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                required
                fullWidth
                type="number"
                label="Target"
                value={form.target}
                onChange={(event) => updateField('target', event.target.value)}
                inputProps={{ min: 1, step: 1 }}
                error={Boolean(fieldErrors.target)}
                helperText={fieldErrors.target || ' '}
              />
              <TextField
                fullWidth
                label="Unit"
                placeholder="e.g. problems, hours"
                value={form.unit}
                onChange={(event) => updateField('unit', event.target.value)}
              />
              <TextField
                fullWidth
                type="date"
                label="Deadline (optional)"
                value={form.deadline}
                onChange={(event) => updateField('deadline', event.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setEditorOpen(false)} disabled={busy}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={busy}>
              Save
            </Button>
          </DialogActions>
        </Box>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!busy) setDeleteTarget(null);
        }}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Delete goal?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Delete &quot;{deleteTarget?.title}&quot;? This action cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setDeleteTarget(null)} disabled={busy}>Cancel</Button>
          <Button onClick={handleDelete} color="error" variant="contained" disabled={busy}>
            Delete
          </Button>
        </DialogActions>
      </ResponsiveDialog>
    </Stack>
  );
}
