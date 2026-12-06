import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import api from '../../api/axios.js';

export const fetchLogs = createAsyncThunk(
  'logs/fetchLogs',
  async (params, { rejectWithValue }) => {
    try {
      const response = await api.get('/logs', { params });
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  }
);

export const setLog = createAsyncThunk(
  'logs/setLog',
  async (log, { rejectWithValue }) => {
    try {
      const response = await api.put('/logs', log);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  }
);

function getLogKey(log) {
  return `${log.date}:${String(log.block)}`;
}

function upsertLog(items, log) {
  const index = items.findIndex((item) => getLogKey(item) === getLogKey(log));
  if (index === -1) {
    items.push(log);
  } else {
    items[index] = log;
  }
}

function removeLog(items, log) {
  const index = items.findIndex((item) => getLogKey(item) === getLogKey(log));
  if (index !== -1) {
    items.splice(index, 1);
  }
}

const logsSlice = createSlice({
  name: 'logs',
  initialState: {
    items: [],
    loading: false,
    error: null,
    mutationError: null,
    pendingByKey: {},
    previousByRequestId: {}
  },
  reducers: {
    clearMutationError(state) {
      state.mutationError = null;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchLogs.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchLogs.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchLogs.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      })
      .addCase(setLog.pending, (state, action) => {
        const log = action.meta.arg;
        const key = getLogKey(log);
        const previousLog = state.items.find((item) => getLogKey(item) === key);
        state.pendingByKey[key] = action.meta.requestId;
        state.previousByRequestId[action.meta.requestId] = {
          key,
          previousLog: previousLog ? { ...previousLog } : null
        };
        state.mutationError = null;
        upsertLog(state.items, {
          ...previousLog,
          ...log,
          _id: previousLog?._id || `optimistic-${action.meta.requestId}`
        });
      })
      .addCase(setLog.fulfilled, (state, action) => {
        const requestId = action.meta.requestId;
        const transaction = state.previousByRequestId[requestId];
        const key = transaction?.key || getLogKey(action.meta.arg);
        if (state.pendingByKey[key] === requestId) {
          upsertLog(state.items, action.payload);
          delete state.pendingByKey[key];
        }
        delete state.previousByRequestId[requestId];
        state.mutationError = null;
      })
      .addCase(setLog.rejected, (state, action) => {
        const requestId = action.meta.requestId;
        const transaction = state.previousByRequestId[requestId];
        if (transaction && state.pendingByKey[transaction.key] === requestId) {
          if (transaction.previousLog) {
            upsertLog(state.items, transaction.previousLog);
          } else {
            removeLog(state.items, action.meta.arg);
          }
          delete state.pendingByKey[transaction.key];
        }
        delete state.previousByRequestId[requestId];
        state.mutationError = action.payload || action.error.message;
      });
  }
});

export const { clearMutationError } = logsSlice.actions;
export default logsSlice.reducer;
