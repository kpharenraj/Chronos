import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Alert,
  Badge,
  Box,
  Button,
  Checkbox,
  Chip,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControl,
  IconButton,
  List,
  ListItem,
  MenuItem,
  Paper,
  Select,
  Skeleton,
  Snackbar,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography
} from '@mui/material';
import {
  addTodo,
  clearMutationError,
  deleteTodo,
  fetchTodos,
  toggleTodo,
  updateTodo
} from '../features/todos/todosSlice.js';
import {
  formatTodoDate,
  getTodoDate,
  isTodoOverdue,
  sortTodos
} from '../utils/todos.js';
import useNow from '../hooks/useNow.js';
import { getUserTimezone } from '../utils/userTimezone.js';
import { todayStr } from '../utils/time.js';
import ResponsiveDialog from '../components/ResponsiveDialog.jsx';

const emptyForm = { title: '', priority: 'medium', dueDate: '' };
const priorityColors = { high: 'error', medium: 'warning', low: 'success' };
const filters = ['all', 'today', 'pending', 'done'];

function getFilteredTodos(items, filter, today) {
  if (filter === 'today') {
    return items.filter((todo) => getTodoDate(todo.dueDate) === today);
  }
  if (filter === 'pending') {
    return items.filter((todo) => !todo.done);
  }
  if (filter === 'done') {
    return items.filter((todo) => todo.done);
  }
  return items;
}

function getFilterLabel(filter) {
  return {
    all: 'No todos yet.',
    today: 'No todos due today.',
    pending: 'No pending todos.',
    done: 'No completed todos.'
  }[filter];
}

function TodoFields({ form, onChange, idPrefix }) {
  return (
    <Stack spacing={2} sx={{ pt: 1 }}>
      <TextField
        autoFocus
        required
        fullWidth
        label="Title"
        value={form.title}
        onChange={(event) => onChange('title', event.target.value)}
      />
      <TextField
        select
        fullWidth
        label="Priority"
        value={form.priority}
        onChange={(event) => onChange('priority', event.target.value)}
      >
        {['high', 'medium', 'low'].map((priority) => (
          <MenuItem key={priority} value={priority}>
            {priority[0].toUpperCase() + priority.slice(1)}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        fullWidth
        type="date"
        label="Due date (optional)"
        value={form.dueDate}
        onChange={(event) => onChange('dueDate', event.target.value)}
        InputLabelProps={{ shrink: true }}
        inputProps={{ id: `${idPrefix}-due-date` }}
      />
    </Stack>
  );
}

export default function Todos() {
  const dispatch = useDispatch();
  const timezone = useSelector(getUserTimezone);
  const now = useNow();
  const {
    items,
    loading,
    error,
    mutationError,
    pendingById
  } = useSelector((state) => state.todos);
  const [form, setForm] = useState(emptyForm);
  const [filter, setFilter] = useState('all');
  const [sortBy, setSortBy] = useState('priority');
  const [editingTodo, setEditingTodo] = useState(null);
  const [editForm, setEditForm] = useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const today = todayStr(timezone, now);

  useEffect(() => {
    dispatch(fetchTodos());
  }, [dispatch, timezone]);

  const counts = useMemo(() => ({
    all: items.length,
    today: items.filter((todo) => getTodoDate(todo.dueDate) === today).length,
    pending: items.filter((todo) => !todo.done).length,
    done: items.filter((todo) => todo.done).length
  }), [items, today]);

  const visibleTodos = useMemo(
    () => sortTodos(getFilteredTodos(items, filter, today), sortBy),
    [items, filter, sortBy, today]
  );

  function updateForm(setter, field, value) {
    setter((current) => ({ ...current, [field]: value }));
  }

  async function handleAdd(event) {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) {
      return;
    }

    setAdding(true);
    const result = await dispatch(addTodo({
      title,
      priority: form.priority,
      dueDate: form.dueDate || null
    }));
    setAdding(false);
    if (addTodo.fulfilled.match(result)) {
      setForm((current) => ({ ...emptyForm, priority: current.priority }));
    }
  }

  function openEdit(todo) {
    setEditingTodo(todo);
    setEditForm({
      title: todo.title,
      priority: todo.priority || 'medium',
      dueDate: getTodoDate(todo.dueDate) || ''
    });
  }

  async function handleEdit(event) {
    event.preventDefault();
    const title = editForm.title.trim();
    if (!title || !editingTodo) {
      return;
    }

    setBusy(true);
    const result = await dispatch(updateTodo({
      id: editingTodo._id,
      data: {
        title,
        priority: editForm.priority,
        dueDate: editForm.dueDate || null
      }
    }));
    setBusy(false);
    if (updateTodo.fulfilled.match(result)) {
      setEditingTodo(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) {
      return;
    }

    setBusy(true);
    const result = await dispatch(deleteTodo(deleteTarget._id));
    setBusy(false);
    if (deleteTodo.fulfilled.match(result)) {
      setDeleteTarget(null);
    }
  }

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1" fontWeight={700}>Todos</Typography>
        <Typography color="text.secondary">Keep track of what needs to get done.</Typography>
      </Box>

      <Paper
        component="form"
        onSubmit={handleAdd}
        noValidate
        variant="outlined"
        sx={{
          p: 2,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr 1.2fr auto' },
          gap: 1.5,
          alignItems: 'center'
        }}
      >
        <TextField
          label="Add a todo"
          value={form.title}
          onChange={(event) => updateForm(setForm, 'title', event.target.value)}
          required
          fullWidth
          inputProps={{ 'aria-label': 'Todo title' }}
        />
        <TextField
          select
          label="Priority"
          value={form.priority}
          onChange={(event) => updateForm(setForm, 'priority', event.target.value)}
          fullWidth
        >
          {['high', 'medium', 'low'].map((priority) => (
            <MenuItem key={priority} value={priority}>
              {priority[0].toUpperCase() + priority.slice(1)}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          type="date"
          label="Due date (optional)"
          value={form.dueDate}
          onChange={(event) => updateForm(setForm, 'dueDate', event.target.value)}
          InputLabelProps={{ shrink: true }}
          fullWidth
        />
        <Button type="submit" variant="contained" disabled={adding || !form.title.trim()}>
          {adding ? 'Adding...' : 'Add'}
        </Button>
      </Paper>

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

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        spacing={2}
        alignItems={{ sm: 'center' }}
      >
        <Tabs
          value={filter}
          onChange={(_, value) => setFilter(value)}
          variant="scrollable"
          scrollButtons="auto"
          aria-label="Todo filters"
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
        <FormControl size="small" sx={{ minWidth: 150 }}>
          <Select
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value)}
            inputProps={{ 'aria-label': 'Sort todos' }}
          >
            <MenuItem value="priority">Priority</MenuItem>
            <MenuItem value="dueDate">Due date</MenuItem>
          </Select>
        </FormControl>
      </Stack>

      {loading ? (
        <Stack spacing={1}>
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} variant="rounded" height={72} />
          ))}
        </Stack>
      ) : visibleTodos.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="text.secondary">{getFilterLabel(filter)}</Typography>
        </Paper>
      ) : (
        <List disablePadding>
          {visibleTodos.map((todo) => {
            const overdue = isTodoOverdue(todo, today);
            const dueDate = getTodoDate(todo.dueDate);
            const isToggling = Boolean(pendingById[String(todo._id)]);
            return (
              <ListItem
                key={todo._id}
                divider
                disableGutters
                sx={{ gap: 1, py: 1.25, alignItems: 'center' }}
              >
                <Checkbox
                  checked={Boolean(todo.done)}
                  disabled={isToggling}
                  onChange={(event) => dispatch(toggleTodo({
                    id: todo._id,
                    done: event.target.checked
                  }))}
                  inputProps={{ 'aria-label': `Mark ${todo.title} ${todo.done ? 'pending' : 'done'}` }}
                />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography
                    fontWeight={550}
                    sx={{
                      overflowWrap: 'anywhere',
                      textDecoration: todo.done ? 'line-through' : 'none',
                      color: todo.done ? 'text.disabled' : 'text.primary'
                    }}
                  >
                    {todo.title}
                  </Typography>
                  <Stack
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    sx={{ mt: 0.75, flexWrap: 'wrap' }}
                  >
                    <Chip
                      label={todo.priority || 'medium'}
                      color={priorityColors[todo.priority] || 'warning'}
                      size="small"
                    />
                    {dueDate && (
                      <Typography
                        variant="body2"
                        color={overdue ? 'error.main' : 'text.secondary'}
                      >
                        Due {formatTodoDate(dueDate)}
                      </Typography>
                    )}
                    {overdue && <Chip label="Overdue" color="error" size="small" />}
                  </Stack>
                </Box>
                <Stack direction="row" spacing={0.25}>
                  <IconButton
                    aria-label={`Edit ${todo.title}`}
                    onClick={() => openEdit(todo)}
                    size="small"
                  >
                    <EditOutlinedIcon fontSize="small" />
                  </IconButton>
                  <IconButton
                    aria-label={`Delete ${todo.title}`}
                    onClick={() => setDeleteTarget(todo)}
                    size="small"
                  >
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Stack>
              </ListItem>
            );
          })}
        </List>
      )}

      <ResponsiveDialog
        open={Boolean(editingTodo)}
        onClose={() => {
          if (!busy) setEditingTodo(null);
        }}
        fullWidth
        maxWidth="xs"
      >
        <Box component="form" onSubmit={handleEdit} noValidate>
          <DialogTitle>Edit todo</DialogTitle>
          <DialogContent>
            <TodoFields
              form={editForm}
              onChange={(field, value) => updateForm(setEditForm, field, value)}
              idPrefix="edit-todo"
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setEditingTodo(null)} disabled={busy}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={busy || !editForm.title.trim()}>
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
        <DialogTitle>Delete todo?</DialogTitle>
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
