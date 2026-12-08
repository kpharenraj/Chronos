import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import api from '../../api/axios.js';
import { observeServerTime } from '../../utils/serverClock.js';

function getErrorMessage(error) {
  return error.response?.data?.message || error.message || 'Request failed';
}

function observeResponse(serverTimestamp, startedAt) {
  if (serverTimestamp) {
    observeServerTime(serverTimestamp, performance.now() - startedAt);
  }
}

export const fetchPomodoroCounts = createAsyncThunk(
  'pomodoro/fetchCounts',
  async (params, { rejectWithValue }) => {
    try {
      const startedAt = performance.now();
      const response = await api.get('/pomodoro', { params });
      observeResponse(response.data.serverNow, startedAt);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const recordPomodoroSession = createAsyncThunk(
  'pomodoro/recordSession',
  async (session, { rejectWithValue }) => {
    try {
      const startedAt = performance.now();
      const response = await api.post('/pomodoro', session);
      observeResponse(response.data.serverNow, startedAt);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

const pomodoroSlice = createSlice({
  name: 'pomodoro',
  initialState: {
    counts: {},
    loading: false,
    error: null,
    saving: false,
    saveError: null
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchPomodoroCounts.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchPomodoroCounts.fulfilled, (state, action) => {
        state.loading = false;
        state.counts = Object.fromEntries(
          action.payload.counts.map(({ date, count }) => [date, count])
        );
      })
      .addCase(fetchPomodoroCounts.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      })
      .addCase(recordPomodoroSession.pending, (state) => {
        state.saving = true;
        state.saveError = null;
      })
      .addCase(recordPomodoroSession.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(recordPomodoroSession.rejected, (state, action) => {
        state.saving = false;
        state.saveError = action.payload || action.error.message;
      });
  }
});

export default pomodoroSlice.reducer;
