import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import api from '../../api/axios.js';

function getErrorMessage(error) {
  return error.response?.data?.message
    || error.response?.data?.error
    || error.message
    || 'Something went wrong';
}

export const login = createAsyncThunk(
  'auth/login',
  async (credentials, { rejectWithValue }) => {
    try {
      const response = await api.post('/auth/login', credentials);
      localStorage.setItem('token', response.data.token);
      return response.data.user;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const register = createAsyncThunk(
  'auth/register',
  async (details, { rejectWithValue }) => {
    try {
      const response = await api.post('/auth/register', details);
      localStorage.setItem('token', response.data.token);
      return response.data.user;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const fetchMe = createAsyncThunk(
  'auth/fetchMe',
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get('/auth/me');
      return response.data.user;
    } catch (error) {
      localStorage.removeItem('token');
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const updateTimezone = createAsyncThunk(
  'auth/updateTimezone',
  async (timezone, { rejectWithValue }) => {
    try {
      const response = await api.patch('/auth/timezone', { timezone });
      return response.data.user;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const updatePreferences = createAsyncThunk(
  'auth/updatePreferences',
  async (preferences, { rejectWithValue }) => {
    try {
      const response = await api.patch('/auth/preferences', preferences);
      return response.data.user;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const logout = createAsyncThunk('auth/logout', async () => {
  localStorage.removeItem('token');
});

const initialState = {
  data: null,
  loading: false,
  error: null,
  timezoneSaving: false,
  timezoneError: null,
  preferencesSaving: false,
  preferencesError: null
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(login.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.loading = false;
        state.data = action.payload;
      })
      .addCase(login.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      })
      .addCase(register.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(register.fulfilled, (state, action) => {
        state.loading = false;
        state.data = action.payload;
      })
      .addCase(register.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      })
      .addCase(fetchMe.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchMe.fulfilled, (state, action) => {
        state.loading = false;
        state.data = action.payload;
      })
      .addCase(fetchMe.rejected, (state) => {
        state.loading = false;
        state.data = null;
        state.error = null;
      })
      .addCase(updateTimezone.pending, (state) => {
        state.timezoneSaving = true;
        state.timezoneError = null;
      })
      .addCase(updateTimezone.fulfilled, (state, action) => {
        state.timezoneSaving = false;
        state.data = action.payload;
      })
      .addCase(updateTimezone.rejected, (state, action) => {
        state.timezoneSaving = false;
        state.timezoneError = action.payload || action.error.message;
      })
      .addCase(updatePreferences.pending, (state) => {
        state.preferencesSaving = true;
        state.preferencesError = null;
      })
      .addCase(updatePreferences.fulfilled, (state, action) => {
        state.preferencesSaving = false;
        state.data = action.payload;
      })
      .addCase(updatePreferences.rejected, (state, action) => {
        state.preferencesSaving = false;
        state.preferencesError = action.payload || action.error.message;
      });
  }
});

export default authSlice.reducer;
