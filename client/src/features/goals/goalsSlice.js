import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import api from '../../api/axios.js';

function getErrorMessage(error) {
  return error.response?.data?.message || error.message || 'Request failed';
}

export const fetchGoals = createAsyncThunk(
  'goals/fetchGoals',
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get('/goals');
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  }
);

export const addGoal = createAsyncThunk(
  'goals/addGoal',
  async (goal, { rejectWithValue }) => {
    try {
      const response = await api.post('/goals', goal);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const updateGoal = createAsyncThunk(
  'goals/updateGoal',
  async ({ id, data }, { rejectWithValue }) => {
    try {
      const response = await api.put(`/goals/${id}`, data);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const deleteGoal = createAsyncThunk(
  'goals/deleteGoal',
  async (id, { rejectWithValue }) => {
    try {
      const response = await api.delete(`/goals/${id}`);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const changeProgress = createAsyncThunk(
  'goals/changeProgress',
  async ({ id, delta }, { rejectWithValue }) => {
    try {
      const response = await api.patch(`/goals/${id}/progress`, { delta });
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

function replaceGoal(items, goal) {
  const index = items.findIndex((item) => String(item._id) === String(goal._id));
  if (index === -1) {
    items.push(goal);
  } else {
    items[index] = goal;
  }
}

const goalsSlice = createSlice({
  name: 'goals',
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
      .addCase(fetchGoals.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchGoals.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload.map((goal) => {
          const currentGoal = state.items.find(
            (item) => String(item._id) === String(goal._id)
          );
          return currentGoal && state.pendingById[String(goal._id)]
            ? { ...goal, progress: currentGoal.progress }
            : goal;
        });
      })
      .addCase(fetchGoals.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      })
      .addCase(addGoal.pending, (state) => {
        state.mutationError = null;
      })
      .addCase(addGoal.fulfilled, (state, action) => {
        replaceGoal(state.items, action.payload);
      })
      .addCase(addGoal.rejected, (state, action) => {
        state.mutationError = action.payload || action.error.message;
      })
      .addCase(updateGoal.pending, (state) => {
        state.mutationError = null;
      })
      .addCase(updateGoal.fulfilled, (state, action) => {
        replaceGoal(state.items, action.payload);
      })
      .addCase(updateGoal.rejected, (state, action) => {
        state.mutationError = action.payload || action.error.message;
      })
      .addCase(changeProgress.pending, (state, action) => {
        const { id, delta } = action.meta.arg;
        const goal = state.items.find((item) => String(item._id) === String(id));
        if (goal) {
          state.previousByRequestId[action.meta.requestId] = {
            id: String(id),
            progress: goal.progress
          };
          state.pendingById[String(id)] = action.meta.requestId;
          const progress = Number(goal.progress);
          goal.progress = Math.max(0, (Number.isFinite(progress) ? progress : 0) + delta);
        }
        state.mutationError = null;
      })
      .addCase(changeProgress.fulfilled, (state, action) => {
        const requestId = action.meta.requestId;
        const transaction = state.previousByRequestId[requestId];
        const id = transaction?.id || String(action.meta.arg.id);
        if (state.pendingById[id] === requestId) {
          replaceGoal(state.items, action.payload);
          delete state.pendingById[id];
        }
        delete state.previousByRequestId[requestId];
      })
      .addCase(changeProgress.rejected, (state, action) => {
        const requestId = action.meta.requestId;
        const transaction = state.previousByRequestId[requestId];
        if (transaction && state.pendingById[transaction.id] === requestId) {
          const goal = state.items.find(
            (item) => String(item._id) === transaction.id
          );
          if (goal) {
            goal.progress = transaction.progress;
          }
          delete state.pendingById[transaction.id];
        }
        delete state.previousByRequestId[requestId];
        state.mutationError = action.payload || action.error.message;
      })
      .addCase(deleteGoal.pending, (state) => {
        state.mutationError = null;
      })
      .addCase(deleteGoal.fulfilled, (state, action) => {
        state.items = state.items.filter(
          (goal) => String(goal._id) !== String(action.meta.arg)
        );
      })
      .addCase(deleteGoal.rejected, (state, action) => {
        state.mutationError = action.payload || action.error.message;
      });
  }
});

export const { clearMutationError } = goalsSlice.actions;
export default goalsSlice.reducer;
