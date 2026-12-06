import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import api from '../../api/axios.js';

function getErrorMessage(error) {
  return error.response?.data?.message || error.message || 'Request failed';
}

export const fetchTodos = createAsyncThunk(
  'todos/fetchTodos',
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get('/todos');
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  }
);

export const addTodo = createAsyncThunk(
  'todos/addTodo',
  async (todo, { rejectWithValue }) => {
    try {
      const response = await api.post('/todos', todo);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const updateTodo = createAsyncThunk(
  'todos/updateTodo',
  async ({ id, data }, { rejectWithValue }) => {
    try {
      const response = await api.put(`/todos/${id}`, data);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const toggleTodo = createAsyncThunk(
  'todos/toggleTodo',
  async ({ id, done }, { rejectWithValue }) => {
    try {
      const response = await api.put(`/todos/${id}`, { done });
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const deleteTodo = createAsyncThunk(
  'todos/deleteTodo',
  async (id, { rejectWithValue }) => {
    try {
      const response = await api.delete(`/todos/${id}`);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

function replaceTodo(items, todo) {
  const index = items.findIndex((item) => String(item._id) === String(todo._id));
  if (index === -1) {
    items.push(todo);
  } else {
    items[index] = todo;
  }
}

const todosSlice = createSlice({
  name: 'todos',
  initialState: {
    items: [],
    loading: false,
    error: null,
    mutationError: null,
    pendingById: {},
    previousByRequestId: {}
  },
  reducers: {
    clearMutationError(state) {
      state.mutationError = null;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchTodos.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchTodos.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload.map((todo) => {
          const currentTodo = state.items.find(
            (item) => String(item._id) === String(todo._id)
          );
          return currentTodo && state.pendingById[String(todo._id)]
            ? { ...todo, done: currentTodo.done }
            : todo;
        });
      })
      .addCase(fetchTodos.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      })
      .addCase(addTodo.pending, (state) => {
        state.mutationError = null;
      })
      .addCase(addTodo.fulfilled, (state, action) => {
        replaceTodo(state.items, action.payload);
      })
      .addCase(addTodo.rejected, (state, action) => {
        state.mutationError = action.payload || action.error.message;
      })
      .addCase(updateTodo.pending, (state) => {
        state.mutationError = null;
      })
      .addCase(updateTodo.fulfilled, (state, action) => {
        replaceTodo(state.items, action.payload);
      })
      .addCase(updateTodo.rejected, (state, action) => {
        state.mutationError = action.payload || action.error.message;
      })
      .addCase(toggleTodo.pending, (state, action) => {
        const { id, done } = action.meta.arg;
        const todo = state.items.find((item) => String(item._id) === String(id));
        if (todo) {
          state.previousByRequestId[action.meta.requestId] = {
            id: String(id),
            done: todo.done
          };
          state.pendingById[String(id)] = action.meta.requestId;
          todo.done = done;
        }
        state.mutationError = null;
      })
      .addCase(toggleTodo.fulfilled, (state, action) => {
        const requestId = action.meta.requestId;
        const transaction = state.previousByRequestId[requestId];
        const id = transaction?.id || String(action.meta.arg.id);
        if (state.pendingById[id] === requestId) {
          replaceTodo(state.items, action.payload);
          delete state.pendingById[id];
        }
        delete state.previousByRequestId[requestId];
      })
      .addCase(toggleTodo.rejected, (state, action) => {
        const requestId = action.meta.requestId;
        const transaction = state.previousByRequestId[requestId];
        if (transaction && state.pendingById[transaction.id] === requestId) {
          const todo = state.items.find(
            (item) => String(item._id) === transaction.id
          );
          if (todo) {
            todo.done = transaction.done;
          }
          delete state.pendingById[transaction.id];
        }
        delete state.previousByRequestId[requestId];
        state.mutationError = action.payload || action.error.message;
      })
      .addCase(deleteTodo.pending, (state) => {
        state.mutationError = null;
      })
      .addCase(deleteTodo.fulfilled, (state, action) => {
        state.items = state.items.filter(
          (todo) => String(todo._id) !== String(action.meta.arg)
        );
      })
      .addCase(deleteTodo.rejected, (state, action) => {
        state.mutationError = action.payload || action.error.message;
      });
  }
});

export const { clearMutationError } = todosSlice.actions;
export default todosSlice.reducer;
