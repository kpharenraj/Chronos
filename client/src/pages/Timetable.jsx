import AddIcon from '@mui/icons-material/Add';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Fab,
  FormControl,
  FormControlLabel,
  FormGroup,
  FormHelperText,
  FormLabel,
  IconButton,
  Menu,
  MenuItem,
  Paper,
  Radio,
  RadioGroup,
  Skeleton,
  Snackbar,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useTheme
} from '@mui/material';
import {
  clearDay,
  copyDay,
  applyTemplate,
  createBlock,
  deleteBlock,
  fetchBlocks,
  fetchTemplates,
  splitBlock,
  updateBlock
} from '../features/blocks/blocksSlice.js';
import {
  formatDuration,
  toMinutes,
  todayStr,
  weekdayOf
} from '../utils/time.js';
import TemplateChooser from '../components/TemplateChooser.jsx';
import TemplateLoaderDialog from '../components/TemplateLoaderDialog.jsx';
import ResponsiveDialog from '../components/ResponsiveDialog.jsx';
import TimeField from '../components/TimeField.jsx';
import useNow from '../hooks/useNow.js';
import { getUserTimezone } from '../utils/userTimezone.js';
import { downloadBlocksBackup } from '../utils/templateBackup.js';
import useTimeFormat from '../hooks/useTimeFormat.js';
import { formatRange } from '../utils/timeFormat.js';
import { BLOCK_COLOR_SWATCHES } from '../constants/blockColors.js';
import { getBlockColorStyle } from '../utils/blockColorStyle.js';

const weekDays = [
  { day: 1, short: 'Mon', name: 'Monday' },
  { day: 2, short: 'Tue', name: 'Tuesday' },
  { day: 3, short: 'Wed', name: 'Wednesday' },
  { day: 4, short: 'Thu', name: 'Thursday' },
  { day: 5, short: 'Fri', name: 'Friday' },
  { day: 6, short: 'Sat', name: 'Saturday' },
  { day: 0, short: 'Sun', name: 'Sunday' }
];

const categories = ['Routine', 'College', 'Fitness', 'Study', 'Leisure'];

const daysByNumber = new Map(weekDays.map((item) => [item.day, item]));

function sortedDays(days) {
  return [...new Set(days || [])].sort((left, right) => left - right);
}

function getErrorMessage(error) {
  return typeof error === 'string' ? error : error?.message || 'Request failed';
}

function getSplitBlock(result, day, originalId) {
  return result.blocks?.find((block) => (
    String(block._id) !== String(originalId)
    && block.daysOfWeek?.length === 1
    && block.daysOfWeek.includes(day)
  ));
}

function FreeTimeRow({ minutes }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ py: 0.5, pl: 2 }}>
      <Box sx={{ width: 1, height: 18, borderLeft: '1px dashed', borderColor: 'divider' }} />
      <Typography variant="caption" color="text.disabled">
        Free: {formatDuration(minutes)}
      </Typography>
      <Box sx={{ flex: 1, borderTop: '1px dashed', borderColor: 'divider' }} />
    </Stack>
  );
}

function FlexibleTaskChips({ block }) {
  const theme = useTheme();
  const colorStyle = getBlockColorStyle(block.color, theme);
  if (block.type !== 'flexible' || !block.tasks?.length) return null;
  return (
    <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" sx={{ mt: 0.75 }}>
      {block.tasks.map((task) => (
        <Chip
          key={task._id || `${task.title}:${task.minutes}`}
          label={`${task.title} · ${task.minutes}m`}
          size="small"
          variant="outlined"
          sx={{
            color: colorStyle.text,
            bgcolor: colorStyle.background,
            borderColor: colorStyle.border
          }}
        />
      ))}
    </Stack>
  );
}

export default function Timetable() {
  const dispatch = useDispatch();
  const theme = useTheme();
  const timezone = useSelector(getUserTimezone);
  const timeFormat = useTimeFormat();
  const now = useNow();
  const today = todayStr(timezone, now);
  const { items: blocks, loading, error } = useSelector((state) => state.blocks);
  const [selectedDay, setSelectedDay] = useState(() => weekdayOf(today));
  const [weekOverview, setWeekOverview] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [copyDialogOpen, setCopyDialogOpen] = useState(false);
  const [copyDays, setCopyDays] = useState([]);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [templateError, setTemplateError] = useState('');
  const [templateSaving, setTemplateSaving] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState(null);
  const [editScope, setEditScope] = useState('day');
  const [form, setForm] = useState({
    title: '',
    startTime: '',
    endTime: '',
    category: '',
    color: BLOCK_COLOR_SWATCHES[0].value,
    daysOfWeek: [],
    type: 'fixed',
    tasks: [],
    note: ''
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteScope, setDeleteScope] = useState('day');
  const [busy, setBusy] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');

  useEffect(() => {
    setSelectedDay(weekdayOf(today));
  }, [today, timezone]);

  const selectedDayName = daysByNumber.get(selectedDay).name;
  const dayBlocks = useMemo(
    () => blocks
      .filter((block) => block.daysOfWeek?.includes(selectedDay))
      .slice()
      .sort((left, right) => toMinutes(left.startTime) - toMinutes(right.startTime)),
    [blocks, selectedDay]
  );

  function openCreateDialog() {
    setEditingBlock(null);
    setEditScope('day');
    setForm({
      title: '',
      startTime: '',
      endTime: '',
      category: '',
      color: BLOCK_COLOR_SWATCHES[0].value,
      daysOfWeek: [selectedDay],
      type: 'fixed',
      tasks: [],
      note: ''
    });
    setFieldErrors({});
    setEditorOpen(true);
  }

  function openEditDialog(block) {
    const blockDays = sortedDays(block.daysOfWeek);
    const defaultDays = blockDays.length > 1 ? [selectedDay] : blockDays;
    setEditingBlock(block);
    setEditScope(blockDays.length > 1 ? 'day' : 'all');
    setForm({
      title: block.title,
      startTime: block.startTime,
      endTime: block.endTime,
      category: block.category || '',
      color: block.color || BLOCK_COLOR_SWATCHES[0].value,
      daysOfWeek: defaultDays,
      type: block.type || 'fixed',
      tasks: (block.tasks || []).map((task) => ({ ...task })),
      note: block.note || ''
    });
    setFieldErrors({});
    setEditorOpen(true);
  }

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: '' }));
  }

  function toggleFormDay(day) {
    const nextDays = form.daysOfWeek.includes(day)
      ? form.daysOfWeek.filter((value) => value !== day)
      : [...form.daysOfWeek, day];
    setForm((current) => ({ ...current, daysOfWeek: sortedDays(nextDays) }));
    setFieldErrors((current) => ({ ...current, daysOfWeek: '' }));
  }

  function updateTask(index, field, value) {
    setForm((current) => ({
      ...current,
      tasks: current.tasks.map((task, taskIndex) => (
        taskIndex === index ? { ...task, [field]: value } : task
      ))
    }));
  }

  function moveTask(index, offset) {
    setForm((current) => {
      const target = index + offset;
      if (target < 0 || target >= current.tasks.length) return current;
      const tasks = [...current.tasks];
      [tasks[index], tasks[target]] = [tasks[target], tasks[index]];
      return { ...current, tasks };
    });
  }

  const taskMinutes = form.tasks.reduce((total, task) => total + (Number(task.minutes) || 0), 0);
  const blockDuration = form.startTime && form.endTime && form.endTime > form.startTime
    ? toMinutes(form.endTime) - toMinutes(form.startTime)
    : 0;
  const overAllocated = form.type === 'flexible'
    && blockDuration > 0
    && taskMinutes > blockDuration;

  async function handleSave(event) {
    event.preventDefault();
    const errors = {};
    if (!form.title.trim()) {
      errors.title = 'Title is required';
    }
    if (!form.startTime || !form.endTime) {
      errors.time = 'Start and end times are required';
    } else if (form.endTime <= form.startTime) {
      errors.time = 'End time must be after start time';
    }
    if (form.daysOfWeek.length === 0) {
      errors.daysOfWeek = 'Select at least one day';
    }
    if (form.type === 'flexible') {
      if (form.tasks.length < 1 || form.tasks.length > 12) {
        errors.tasks = 'A flexible block needs 1 to 12 tasks';
      } else if (form.tasks.some((task) => !task.title.trim())) {
        errors.tasks = 'Every task needs a title';
      } else if (form.tasks.some((task) => (
        !Number.isInteger(Number(task.minutes))
        || Number(task.minutes) < 5
        || Number(task.minutes) > 600
      ))) {
        errors.tasks = 'Task minutes must be an integer from 5 to 600';
      }
      if (overAllocated) {
        errors.tasks = `Planned ${taskMinutes} min exceeds the ${blockDuration} min block`;
      }
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const data = {
      title: form.title.trim(),
      startTime: form.startTime,
      endTime: form.endTime,
      category: form.category || null,
      color: form.color,
      daysOfWeek: sortedDays(form.daysOfWeek),
      type: form.type,
      tasks: form.type === 'flexible' ? form.tasks : [],
      note: form.note
    };

    setBusy(true);
    try {
      if (!editingBlock) {
        await dispatch(createBlock(data)).unwrap();
        await dispatch(fetchBlocks());
        setEditorOpen(false);
        return;
      }

      let blockId = editingBlock._id;
      if (editingBlock.daysOfWeek.length > 1 && editScope === 'day') {
        const result = await dispatch(splitBlock({
          id: editingBlock._id,
          day: selectedDay
        })).unwrap();
        const singleDayBlock = getSplitBlock(result, selectedDay, editingBlock._id);
        if (!singleDayBlock) {
          throw new Error('Could not find the block created for this day');
        }
        blockId = singleDayBlock._id;
        setEditingBlock(singleDayBlock);
        setEditScope('all');
        await dispatch(fetchBlocks());
      }

      await dispatch(updateBlock({ id: blockId, data })).unwrap();
      await dispatch(fetchBlocks());
      setEditorOpen(false);
    } catch (requestError) {
      setSnackbarMessage(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function openTemplateLoader() {
    setTemplateDialogOpen(true);
    setTemplatesLoading(true);
    setTemplateError('');
    try {
      setTemplates(await dispatch(fetchTemplates()).unwrap());
    } catch (requestError) {
      setTemplateError(getErrorMessage(requestError));
    } finally {
      setTemplatesLoading(false);
    }
  }

  async function handleApplyTemplate(data) {
    setTemplateSaving(true);
    setTemplateError('');
    try {
      const result = await dispatch(applyTemplate(data)).unwrap();
      await dispatch(fetchBlocks()).unwrap();
      setTemplateDialogOpen(false);
      setSnackbarMessage(data.mode === 'append'
        ? `Template applied. ${result.skipped} duplicate block(s) skipped.`
        : 'Template replaced your timetable.');
    } catch (requestError) {
      setTemplateError(getErrorMessage(requestError));
    } finally {
      setTemplateSaving(false);
    }
  }

  async function handleCopyDay() {
    setBusy(true);
    try {
      await dispatch(copyDay({
        fromDay: selectedDay,
        toDays: sortedDays(copyDays),
        replace: true
      })).unwrap();
      await dispatch(fetchBlocks());
      setCopyDialogOpen(false);
    } catch (requestError) {
      setSnackbarMessage(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function handleClearDay() {
    setBusy(true);
    try {
      await dispatch(clearDay({ day: selectedDay })).unwrap();
      await dispatch(fetchBlocks());
      setClearDialogOpen(false);
    } catch (requestError) {
      setSnackbarMessage(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) {
      return;
    }

    setBusy(true);
    try {
      let blockToDelete = deleteTarget;
      if (deleteTarget.daysOfWeek.length > 1 && deleteScope === 'day') {
        const result = await dispatch(splitBlock({
          id: deleteTarget._id,
          day: selectedDay
        })).unwrap();
        const singleDayBlock = getSplitBlock(result, selectedDay, deleteTarget._id);
        if (!singleDayBlock) {
          throw new Error('Could not find the block created for this day');
        }
        blockToDelete = singleDayBlock;
        setDeleteTarget(singleDayBlock);
        await dispatch(fetchBlocks());
      }

      await dispatch(deleteBlock(blockToDelete._id)).unwrap();
      await dispatch(fetchBlocks());
      setDeleteTarget(null);
    } catch (requestError) {
      setSnackbarMessage(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  function renderEditorDialog() {
    const multipleDays = editingBlock?.daysOfWeek?.length > 1;
    return (
      <ResponsiveDialog
        open={editorOpen}
        onClose={() => {
          if (!busy) setEditorOpen(false);
        }}
        fullWidth
        maxWidth="sm"
      >
        <Box component="form" onSubmit={handleSave} noValidate>
          <DialogTitle>{editingBlock ? 'Edit block' : 'Add block'}</DialogTitle>
          <DialogContent>
            <Stack spacing={2.5} sx={{ pt: 1 }}>
              {multipleDays && (
                <FormControl>
                  <FormLabel>Apply changes</FormLabel>
                  <RadioGroup
                    value={editScope}
                    onChange={(event) => {
                      const scope = event.target.value;
                      setEditScope(scope);
                      setForm((current) => ({
                        ...current,
                        daysOfWeek: scope === 'day'
                          ? [selectedDay]
                          : sortedDays(editingBlock.daysOfWeek)
                      }));
                    }}
                  >
                    <FormControlLabel
                      value="day"
                      control={<Radio />}
                      label={`Only on ${selectedDayName}`}
                    />
                    <FormControlLabel
                      value="all"
                      control={<Radio />}
                      label="On all days this block runs"
                    />
                  </RadioGroup>
                </FormControl>
              )}
              <FormControl>
                <FormLabel>Block type</FormLabel>
                <ToggleButtonGroup
                  exclusive
                  value={form.type}
                  onChange={(_, type) => {
                    if (!type) return;
                    setForm((current) => ({
                      ...current,
                      type,
                      tasks: type === 'flexible' && current.tasks.length === 0
                        ? [{
                          title: '',
                          minutes: 30,
                          category: current.category || 'Study'
                        }]
                        : current.tasks
                    }));
                    setFieldErrors((current) => ({ ...current, tasks: '' }));
                  }}
                  aria-label="Block type"
                  size="small"
                >
                  <ToggleButton value="fixed">Fixed block</ToggleButton>
                  <ToggleButton value="flexible">Flexible (task pool)</ToggleButton>
                </ToggleButtonGroup>
              </FormControl>
              <TextField
                autoFocus
                label="Title"
                value={form.title}
                onChange={(event) => updateForm('title', event.target.value)}
                error={Boolean(fieldErrors.title)}
                helperText={fieldErrors.title || ' '}
                required
                fullWidth
              />
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
                <TimeField
                  label="Start time"
                  value={form.startTime}
                  onChange={(value) => updateForm('startTime', value)}
                  error={Boolean(fieldErrors.time)}
                  required
                />
                <TimeField
                  label="End time"
                  value={form.endTime}
                  onChange={(value) => updateForm('endTime', value)}
                  error={Boolean(fieldErrors.time)}
                  required
                />
              </Box>
              {fieldErrors.time && (
                <FormHelperText error sx={{ mt: -2 }}>
                  {fieldErrors.time}
                </FormHelperText>
              )}
              <TextField
                select
                label="Category"
                value={form.category}
                onChange={(event) => {
                  updateForm('category', event.target.value);
                  setForm((current) => ({
                    ...current,
                    tasks: current.tasks.map((task) => ({
                      ...task,
                      category: task.category || event.target.value || 'Study'
                    }))
                  }));
                }}
                fullWidth
              >
                <MenuItem value=""><em>None</em></MenuItem>
                {categories.map((category) => (
                  <MenuItem key={category} value={category}>{category}</MenuItem>
                ))}
              </TextField>
              {form.type === 'flexible' && (
                <Stack spacing={1.5}>
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    justifyContent="space-between"
                    alignItems={{ sm: 'center' }}
                  >
                    <Typography fontWeight={650}>Tasks</Typography>
                    <Typography
                      color={overAllocated ? 'error.main' : 'text.secondary'}
                      aria-live="polite"
                    >
                      Planned {taskMinutes} / {blockDuration || '--'} min,{' '}
                      {blockDuration ? Math.max(0, blockDuration - taskMinutes) : '--'} min free
                    </Typography>
                  </Stack>
                  {overAllocated && (
                    <Alert severity="error">
                      Planned minutes exceed the block duration. Reduce task minutes or extend the block.
                    </Alert>
                  )}
                  {fieldErrors.tasks && !overAllocated && (
                    <FormHelperText error>{fieldErrors.tasks}</FormHelperText>
                  )}
                  {form.tasks.map((task, index) => (
                    <Paper key={task._id || `task-${index}`} variant="outlined" sx={{ p: 1.5 }}>
                      <Stack spacing={1.25}>
                        <Stack
                          direction={{ xs: 'column', sm: 'row' }}
                          spacing={1}
                          alignItems={{ sm: 'center' }}
                        >
                          <TextField
                            label="Task title"
                            value={task.title}
                            onChange={(event) => updateTask(index, 'title', event.target.value)}
                            inputProps={{ maxLength: 60 }}
                            fullWidth
                          />
                          <TextField
                            label="Minutes"
                            type="number"
                            value={task.minutes}
                            onChange={(event) => updateTask(
                              index,
                              'minutes',
                              event.target.value === '' ? '' : Number(event.target.value)
                            )}
                            inputProps={{ min: 5, max: 600, step: 5 }}
                            sx={{ width: { xs: '100%', sm: 132 } }}
                          />
                          <TextField
                            select
                            label="Task category"
                            value={task.category || form.category || 'Study'}
                            onChange={(event) => updateTask(index, 'category', event.target.value)}
                            sx={{ width: { xs: '100%', sm: 160 } }}
                          >
                            {categories.map((category) => (
                              <MenuItem key={category} value={category}>{category}</MenuItem>
                            ))}
                          </TextField>
                          <Stack direction="row">
                            <Tooltip title="Move task up">
                              <span>
                                <IconButton
                                  aria-label={`Move ${task.title || 'task'} up`}
                                  disabled={index === 0}
                                  onClick={() => moveTask(index, -1)}
                                  size="small"
                                >
                                  <ArrowUpwardIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                            <Tooltip title="Move task down">
                              <span>
                                <IconButton
                                  aria-label={`Move ${task.title || 'task'} down`}
                                  disabled={index === form.tasks.length - 1}
                                  onClick={() => moveTask(index, 1)}
                                  size="small"
                                >
                                  <ArrowDownwardIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                            <Tooltip title="Remove task">
                              <span>
                                <IconButton
                                  aria-label={`Remove ${task.title || 'task'}`}
                                  disabled={form.tasks.length <= 1}
                                  onClick={() => setForm((current) => ({
                                    ...current,
                                    tasks: current.tasks.filter((_, taskIndex) => taskIndex !== index)
                                  }))}
                                  size="small"
                                >
                                  <DeleteOutlineIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                          </Stack>
                        </Stack>
                        <Stack direction="row" spacing={0.75} alignItems="center">
                          <Typography variant="caption" color="text.secondary">
                            Quick minutes:
                          </Typography>
                          {[15, 30, 45, 60].map((minutes) => (
                            <Button
                              key={minutes}
                              size="small"
                              variant={Number(task.minutes) === minutes ? 'contained' : 'outlined'}
                              onClick={() => updateTask(index, 'minutes', minutes)}
                            >
                              {minutes}
                            </Button>
                          ))}
                        </Stack>
                      </Stack>
                    </Paper>
                  ))}
                  <Button
                    variant="outlined"
                    disabled={form.tasks.length >= 12}
                    onClick={() => setForm((current) => ({
                      ...current,
                      tasks: [...current.tasks, {
                        title: '',
                        minutes: 30,
                        category: current.category || 'Study'
                      }]
                    }))}
                  >
                    Add task
                  </Button>
                </Stack>
              )}
              <TextField
                label="Note (optional)"
                value={form.note}
                onChange={(event) => updateForm('note', event.target.value)}
                inputProps={{ maxLength: 200 }}
                fullWidth
              />
              <Box>
                <FormLabel component="legend">Color</FormLabel>
                <Stack direction="row" spacing={0.75} sx={{ mt: 1, flexWrap: 'wrap' }}>
                  {BLOCK_COLOR_SWATCHES.map((color) => (
                    <Tooltip title={color.label} key={color.value}>
                      <IconButton
                        aria-label={`Select ${color.label} color`}
                        aria-pressed={form.color === color.value}
                        onClick={() => updateForm('color', color.value)}
                        sx={{
                          border: 2,
                          borderColor: form.color === color.value
                            ? 'primary.main'
                            : 'transparent'
                        }}
                      >
                        <Box
                          aria-hidden="true"
                          sx={{
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            bgcolor: color.value,
                            border: `1px solid ${getBlockColorStyle(color.value, theme).border}`
                          }}
                        />
                      </IconButton>
                    </Tooltip>
                  ))}
                </Stack>
              </Box>
              <FormControl error={Boolean(fieldErrors.daysOfWeek)}>
                <FormLabel component="legend">Days</FormLabel>
                <FormGroup row>
                  {weekDays.map(({ day, short }) => (
                    <FormControlLabel
                      key={day}
                      label={short}
                      control={(
                        <Checkbox
                          checked={form.daysOfWeek.includes(day)}
                          disabled={multipleDays && editScope === 'day'}
                          onChange={() => toggleFormDay(day)}
                        />
                      )}
                    />
                  ))}
                </FormGroup>
                {fieldErrors.daysOfWeek && (
                  <FormHelperText>{fieldErrors.daysOfWeek}</FormHelperText>
                )}
                {multipleDays && editScope === 'day' && (
                  <FormHelperText>These changes apply only to {selectedDayName}.</FormHelperText>
                )}
              </FormControl>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setEditorOpen(false)} disabled={busy}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={busy || overAllocated}>
              {busy ? <CircularProgress size={20} color="inherit" /> : 'Save'}
            </Button>
          </DialogActions>
        </Box>
      </ResponsiveDialog>
    );
  }

  const overviewColumns = weekDays.map(({ day, short }) => ({
    day,
    short,
    blocks: blocks
      .filter((block) => block.daysOfWeek?.includes(day))
      .slice()
      .sort((left, right) => toMinutes(left.startTime) - toMinutes(right.startTime))
  }));

  return (
    <Box sx={{ minWidth: 0 }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ sm: 'center' }}
        spacing={1}
        sx={{ mb: 2 }}
      >
        <Box>
          <Typography variant="h4" component="h1" fontWeight={700}>Timetable</Typography>
          <Typography color="text.secondary">{selectedDayName}&apos;s schedule</Typography>
        </Box>
        <Stack direction="row" alignItems="center" justifyContent="space-between">
          <FormControlLabel
            control={(
              <Switch
                checked={weekOverview}
                onChange={(event) => setWeekOverview(event.target.checked)}
              />
            )}
            label="Week overview"
          />
          <Tooltip title="Timetable actions">
            <IconButton
              aria-label="Timetable actions"
              onClick={(event) => setMenuAnchor(event.currentTarget)}
            >
              <MoreVertIcon />
            </IconButton>
          </Tooltip>
          <Menu
            anchorEl={menuAnchor}
            open={Boolean(menuAnchor)}
            onClose={() => setMenuAnchor(null)}
          >
            <MenuItem
              disabled={dayBlocks.length === 0}
              onClick={() => {
                setMenuAnchor(null);
                setCopyDays([]);
                setCopyDialogOpen(true);
              }}
            >
              Copy this day to...
            </MenuItem>
            <MenuItem
              disabled={dayBlocks.length === 0}
              onClick={() => {
                setMenuAnchor(null);
                setClearDialogOpen(true);
              }}
            >
              Clear this day
            </MenuItem>
            <MenuItem
              onClick={() => {
                setMenuAnchor(null);
                void openTemplateLoader();
              }}
            >
              Load template...
            </MenuItem>
          </Menu>
        </Stack>
      </Stack>

      <Tabs
        value={selectedDay}
        onChange={(_, value) => setSelectedDay(value)}
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
        sx={{ borderBottom: 1, borderColor: 'divider', mb: 2.5 }}
      >
        {weekDays.map(({ day, short }) => (
          <Tab key={day} value={day} label={short} />
        ))}
      </Tabs>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {loading ? (
        <Stack spacing={1.5}>
          <Skeleton variant="rounded" height={88} />
          <Skeleton variant="rounded" height={88} />
          <Skeleton variant="rounded" height={88} />
        </Stack>
      ) : blocks.length === 0 ? (
        <TemplateChooser
          onApplied={() => setSnackbarMessage('Template added to your timetable.')}
        />
      ) : weekOverview ? (
        <Box sx={{ overflowX: 'auto', pb: 1 }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(145px, 1fr))',
              gap: 1,
              minWidth: 1050
            }}
          >
            {overviewColumns.map(({ day, short, blocks: columnBlocks }) => (
              <Paper key={day} variant="outlined" sx={{ p: 1.25, minHeight: 180 }}>
                <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                  {short}
                </Typography>
                <Stack spacing={0.75}>
                  {columnBlocks.length === 0 ? (
                    <Typography variant="caption" color="text.disabled">No blocks</Typography>
                  ) : columnBlocks.map((block) => {
                    const blockColor = getBlockColorStyle(block.color, theme);
                    return (
                      <Box
                        key={block._id}
                        sx={{
                          borderLeft: `3px solid ${blockColor.background}`,
                          bgcolor: blockColor.background,
                          color: blockColor.text,
                          borderRadius: 1,
                          px: 0.75,
                          py: 0.5
                        }}
                      >
                        <Typography
                          variant="caption"
                          display="block"
                          sx={{ color: blockColor.text, opacity: 0.9 }}
                        >
                          {formatRange(block.startTime, block.endTime, timeFormat)}
                        </Typography>
                        <Typography variant="caption" display="block" noWrap title={block.title}>
                          {block.title}
                        </Typography>
                        <FlexibleTaskChips block={block} />
                      </Box>
                    );
                  })}
                </Stack>
              </Paper>
            ))}
          </Box>
        </Box>
      ) : (
        <Stack spacing={0.75}>
          {dayBlocks.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 3 }}>
              <Typography color="text.secondary">
                No blocks scheduled for {selectedDayName}.
              </Typography>
            </Paper>
          ) : dayBlocks.map((block, index) => {
            const previousBlock = dayBlocks[index - 1];
            const gap = previousBlock
              ? toMinutes(block.startTime) - toMinutes(previousBlock.endTime)
              : 0;
            const color = getBlockColorStyle(block.color, theme);
            return (
              <Fragment key={block._id}>
                {gap > 0 && <FreeTimeRow minutes={gap} />}
                <Paper
                  variant="outlined"
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: {
                      xs: 'minmax(0, 1fr) 44px',
                      sm: '115px minmax(0, 1fr) auto 40px 40px'
                    },
                    gridTemplateRows: { xs: 'auto auto', sm: 'auto auto' },
                    alignItems: 'center',
                    columnGap: { xs: 0.5, sm: 1.5 },
                    rowGap: { xs: 0.5, sm: 0 },
                    p: { xs: 1.25, sm: 2 },
                    border: `1px solid ${color.border}`,
                    borderLeft: `5px solid ${color.background}`,
                    bgcolor: color.background,
                    color: color.text
                  }}
                >
                  <Typography
                    variant="body2"
                    sx={{
                      gridColumn: 1,
                      gridRow: 1,
                      fontVariantNumeric: 'tabular-nums',
                      color: color.text,
                      opacity: 0.9
                    }}
                  >
                    {formatRange(block.startTime, block.endTime, timeFormat)}
                  </Typography>
                  <Box
                    sx={{
                      gridColumn: { xs: '1 / 3', sm: 2 },
                      gridRow: { xs: 2, sm: block.type === 'flexible' ? '1 / 3' : 1 },
                      minWidth: 0
                    }}
                  >
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={0.75}
                      alignItems={{ sm: 'center' }}
                      flexWrap="wrap"
                    >
                      <Typography
                        fontWeight={600}
                        sx={{ color: color.text, overflowWrap: 'anywhere' }}
                      >
                        {block.title}
                      </Typography>
                      <Chip
                        label={block.category || 'Uncategorized'}
                        size="small"
                        sx={{
                          color: color.text,
                          bgcolor: color.background,
                          borderColor: color.border
                        }}
                      />
                    </Stack>
                    <FlexibleTaskChips block={block} />
                  </Box>
                  <Tooltip title="Edit block">
                    <IconButton
                      aria-label={`Edit ${block.title}`}
                      onClick={() => openEditDialog(block)}
                      size="small"
                      sx={{
                        gridColumn: { xs: 2, sm: 4 },
                        gridRow: { xs: 1, sm: 1 }
                      }}
                    >
                      <EditOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Delete block">
                    <IconButton
                      aria-label={`Delete ${block.title}`}
                      onClick={() => {
                        setDeleteTarget(block);
                        setDeleteScope('day');
                      }}
                      size="small"
                      sx={{
                        gridColumn: { xs: 2, sm: 5 },
                        gridRow: { xs: 2, sm: 1 }
                      }}
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Paper>
              </Fragment>
            );
          })}
        </Stack>
      )}

      <Fab
        color="primary"
        aria-label="Add block"
        onClick={openCreateDialog}
        sx={{
          position: 'fixed',
          right: { xs: 20, sm: 32 },
          bottom: {
            xs: 'calc(var(--bottom-nav-height) + env(safe-area-inset-bottom) + 16px)',
            md: 32
          },
          zIndex: (theme) => theme.zIndex.speedDial
        }}
      >
        <AddIcon />
      </Fab>

      {renderEditorDialog()}

      <TemplateLoaderDialog
        open={templateDialogOpen}
        templates={templates}
        blocks={blocks}
        downloadBackup={(currentBlocks) => downloadBlocksBackup(currentBlocks, { timezone })}
        loading={templatesLoading}
        saving={templateSaving}
        error={templateError}
        onClose={() => setTemplateDialogOpen(false)}
        onApply={handleApplyTemplate}
      />

      <ResponsiveDialog
        open={copyDialogOpen}
        onClose={() => {
          if (!busy) setCopyDialogOpen(false);
        }}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Copy {selectedDayName}&apos;s schedule</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 1.5 }}>
            Choose the days to copy this schedule to.
          </DialogContentText>
          <Alert severity="warning" sx={{ mb: 1.5 }}>
            This replaces the selected days&apos; schedules.
          </Alert>
          <FormGroup>
            {weekDays.filter(({ day }) => day !== selectedDay).map(({ day, name }) => (
              <FormControlLabel
                key={day}
                label={name}
                control={(
                  <Checkbox
                    checked={copyDays.includes(day)}
                    onChange={() => {
                      setCopyDays((current) => current.includes(day)
                        ? current.filter((value) => value !== day)
                        : [...current, day]);
                    }}
                  />
                )}
              />
            ))}
          </FormGroup>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCopyDialogOpen(false)} disabled={busy}>Cancel</Button>
          <Button
            variant="contained"
            disabled={busy || copyDays.length === 0}
            onClick={handleCopyDay}
          >
            {busy ? <CircularProgress size={20} color="inherit" /> : 'Copy schedule'}
          </Button>
        </DialogActions>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={clearDialogOpen}
        onClose={() => {
          if (!busy) setClearDialogOpen(false);
        }}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Clear {selectedDayName}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This removes {selectedDayName} from all your blocks. Blocks with no remaining days will be deleted.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setClearDialogOpen(false)} disabled={busy}>Cancel</Button>
          <Button color="error" variant="contained" disabled={busy} onClick={handleClearDay}>
            {busy ? <CircularProgress size={20} color="inherit" /> : 'Clear day'}
          </Button>
        </DialogActions>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!busy) setDeleteTarget(null);
        }}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Delete block?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {deleteTarget?.title}
          </DialogContentText>
          {deleteTarget?.daysOfWeek.length > 1 && (
            <RadioGroup
              value={deleteScope}
              onChange={(event) => setDeleteScope(event.target.value)}
              sx={{ mt: 1 }}
            >
              <FormControlLabel
                value="day"
                control={<Radio />}
                label={`Delete only from ${selectedDayName}`}
              />
              <FormControlLabel
                value="all"
                control={<Radio />}
                label="Delete from all days"
              />
            </RadioGroup>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} disabled={busy}>Cancel</Button>
          <Button color="error" variant="contained" disabled={busy} onClick={handleDelete}>
            {busy ? <CircularProgress size={20} color="inherit" /> : 'Delete'}
          </Button>
        </DialogActions>
      </ResponsiveDialog>

      <Snackbar
        open={Boolean(snackbarMessage)}
        autoHideDuration={6000}
        onClose={() => setSnackbarMessage('')}
      >
        <Alert severity="error" variant="filled" onClose={() => setSnackbarMessage('')}>
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </Box>
  );
}
