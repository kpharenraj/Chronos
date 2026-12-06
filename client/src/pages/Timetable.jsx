import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import dayjs from 'dayjs';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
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
  Tooltip,
  Typography
} from '@mui/material';
import {
  clearDay,
  copyDay,
  createBlock,
  deleteBlock,
  fetchBlocks,
  splitBlock,
  updateBlock
} from '../features/blocks/blocksSlice.js';
import { formatDuration, toMinutes } from '../utils/time.js';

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
const colors = [
  { label: 'Blue', value: '#2196f3' },
  { label: 'Green', value: '#4caf50' },
  { label: 'Red', value: '#f44336' },
  { label: 'Purple', value: '#9c27b0' },
  { label: 'Orange', value: '#ff9800' },
  { label: 'Teal', value: '#009688' },
  { label: 'Pink', value: '#e91e63' },
  { label: 'Indigo', value: '#3f51b5' }
];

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

export default function Timetable() {
  const dispatch = useDispatch();
  const { items: blocks, loading, error } = useSelector((state) => state.blocks);
  const [selectedDay, setSelectedDay] = useState(() => dayjs().day());
  const [weekOverview, setWeekOverview] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [copyDialogOpen, setCopyDialogOpen] = useState(false);
  const [copyDays, setCopyDays] = useState([]);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState(null);
  const [editScope, setEditScope] = useState('day');
  const [form, setForm] = useState({
    title: '',
    startTime: '',
    endTime: '',
    category: '',
    color: colors[0].value,
    daysOfWeek: []
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteScope, setDeleteScope] = useState('day');
  const [busy, setBusy] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');

  const selectedDayName = daysByNumber.get(selectedDay).name;
  const dayBlocks = useMemo(
    () => blocks
      .filter((block) => block.daysOfWeek?.includes(selectedDay))
      .slice()
      .sort((left, right) => toMinutes(left.startTime) - toMinutes(right.startTime)),
    [blocks, selectedDay]
  );

  useEffect(() => {
    dispatch(fetchBlocks());
  }, [dispatch]);

  function openCreateDialog() {
    setEditingBlock(null);
    setEditScope('day');
    setForm({
      title: '',
      startTime: '',
      endTime: '',
      category: '',
      color: colors[0].value,
      daysOfWeek: [selectedDay]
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
      color: block.color || colors[0].value,
      daysOfWeek: defaultDays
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
      daysOfWeek: sortedDays(form.daysOfWeek)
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
      <Dialog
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
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
                <TextField
                  label="Start time"
                  type="time"
                  value={form.startTime}
                  onChange={(event) => updateForm('startTime', event.target.value)}
                  InputLabelProps={{ shrink: true }}
                  inputProps={{ step: 60 }}
                  required
                  fullWidth
                />
                <TextField
                  label="End time"
                  type="time"
                  value={form.endTime}
                  onChange={(event) => updateForm('endTime', event.target.value)}
                  InputLabelProps={{ shrink: true }}
                  inputProps={{ step: 60 }}
                  required
                  fullWidth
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
                onChange={(event) => updateForm('category', event.target.value)}
                fullWidth
              >
                <MenuItem value=""><em>None</em></MenuItem>
                {categories.map((category) => (
                  <MenuItem key={category} value={category}>{category}</MenuItem>
                ))}
              </TextField>
              <Box>
                <FormLabel component="legend">Color</FormLabel>
                <Stack direction="row" spacing={0.75} sx={{ mt: 1, flexWrap: 'wrap' }}>
                  {colors.map((color) => (
                    <Tooltip title={color.label} key={color.value}>
                      <IconButton
                        aria-label={`Select ${color.label} color`}
                        aria-pressed={form.color === color.value}
                        onClick={() => updateForm('color', color.value)}
                        sx={{
                          border: 2,
                          borderColor: form.color === color.value ? 'primary.main' : 'transparent'
                        }}
                      >
                        <Box
                          aria-hidden="true"
                          sx={{
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            bgcolor: color.value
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
            <Button type="submit" variant="contained" disabled={busy}>
              {busy ? <CircularProgress size={20} color="inherit" /> : 'Save'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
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
    <Box sx={{ pb: 10 }}>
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
                  ) : columnBlocks.map((block) => (
                    <Box
                      key={block._id}
                      sx={{
                        borderLeft: `3px solid ${block.color || '#8b9cff'}`,
                        bgcolor: 'action.hover',
                        borderRadius: 1,
                        px: 0.75,
                        py: 0.5
                      }}
                    >
                      <Typography variant="caption" display="block" color="text.secondary">
                        {block.startTime}–{block.endTime}
                      </Typography>
                      <Typography variant="caption" display="block" noWrap title={block.title}>
                        {block.title}
                      </Typography>
                    </Box>
                  ))}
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
            const color = block.color || '#8b9cff';
            return (
              <Fragment key={block._id}>
                {gap > 0 && <FreeTimeRow minutes={gap} />}
                <Paper
                  variant="outlined"
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: {
                      xs: '88px minmax(0, 1fr) 40px',
                      sm: '115px minmax(0, 1fr) auto 40px 40px'
                    },
                    gridTemplateRows: { xs: 'auto auto', sm: 'auto' },
                    alignItems: 'center',
                    columnGap: { xs: 0.5, sm: 1.5 },
                    rowGap: { xs: 0.5, sm: 0 },
                    p: { xs: 1.25, sm: 2 },
                    borderLeft: `5px solid ${color}`
                  }}
                >
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{
                      gridColumn: 1,
                      gridRow: { xs: '1 / 3', sm: 1 },
                      fontVariantNumeric: 'tabular-nums'
                    }}
                  >
                    {block.startTime}–{block.endTime}
                  </Typography>
                  <Box sx={{ gridColumn: 2, gridRow: 1, minWidth: 0 }}>
                    <Typography fontWeight={600} noWrap>{block.title}</Typography>
                  </Box>
                  <Chip
                    label={block.category || 'Uncategorized'}
                    size="small"
                    sx={{
                      gridColumn: { xs: 2, sm: 3 },
                      gridRow: { xs: 2, sm: 1 },
                      justifySelf: 'start'
                    }}
                  />
                  <Tooltip title="Edit block">
                    <IconButton
                      aria-label={`Edit ${block.title}`}
                      onClick={() => openEditDialog(block)}
                      size="small"
                      sx={{
                        gridColumn: { xs: 3, sm: 4 },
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
                        gridColumn: { xs: 3, sm: 5 },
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
          bottom: { xs: 88, sm: 32 },
          zIndex: (theme) => theme.zIndex.speedDial
        }}
      >
        <AddIcon />
      </Fab>

      {renderEditorDialog()}

      <Dialog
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
      </Dialog>

      <Dialog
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
      </Dialog>

      <Dialog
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
      </Dialog>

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
