import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import api from '../../api/axios.js';

function getErrorMessage(error) {
  return error.response?.data?.message || error.message || 'Request failed';
}

export const fetchSessions = createAsyncThunk(
  'sessions/fetchSessions',
  async (params, { rejectWithValue }) => {
    try {
      const response = await api.get('/sessions', { params });
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const startSession = createAsyncThunk(
  'sessions/startSession',
  async (data, { rejectWithValue }) => {
    try {
      const response = await api.post('/sessions/start', data);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

function createSessionAction(action, path, getBody = () => ({})) {
  return createAsyncThunk(`sessions/${action}`, async (argument, { rejectWithValue }) => {
    try {
      const response = await api.post(`/sessions/${argument.id}/${path}`, getBody(argument));
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  });
}

export const pauseSession = createSessionAction('pauseSession', 'pause');
export const resumeSession = createSessionAction('resumeSession', 'resume');
export const completeSession = createSessionAction('completeSession', 'complete');
export const skipSession = createSessionAction('skipSession', 'skip', ({ reason }) => ({ reason }));

function upsertSession(items, session) {
  const index = items.findIndex((item) => item._id === session._id);
  if (index === -1) {
    items.push(session);
  } else {
    items[index] = session;
  }
}

const mutationActions = [
  startSession,
  pauseSession,
  resumeSession,
  completeSession,
  skipSession
];

const sessionsSlice = createSlice({
  name: 'sessions',
  initialState: {
    items: [],
    loading: false,
    mutationLoading: false,
    error: null,
    mutationError: null
  },
  reducers: {
    clearSessionMutationError(state) {
      state.mutationError = null;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchSessions.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchSessions.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchSessions.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      });

    for (const action of mutationActions) {
      builder
        .addCase(action.pending, (state) => {
          state.mutationLoading = true;
          state.mutationError = null;
        })
        .addCase(action.fulfilled, (state, result) => {
          state.mutationLoading = false;
          upsertSession(state.items, result.payload);
        })
        .addCase(action.rejected, (state, result) => {
          state.mutationLoading = false;
          state.mutationError = result.payload || result.error.message;
        });
    }
  }
});

export const { clearSessionMutationError } = sessionsSlice.actions;
export default sessionsSlice.reducer;
