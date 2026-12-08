import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import api from '../../api/axios.js';

function getErrorMessage(error) {
  return error.response?.data?.message || error.message || 'Request failed';
}

export const fetchBlocks = createAsyncThunk(
  'blocks/fetchBlocks',
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get('/blocks');
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  }
);

export const fetchTemplates = createAsyncThunk(
  'blocks/fetchTemplates',
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get('/templates');
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const applyTemplate = createAsyncThunk(
  'blocks/applyTemplate',
  async (data, { rejectWithValue }) => {
    try {
      const response = await api.post('/templates/apply', data);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const createBlock = createAsyncThunk(
  'blocks/createBlock',
  async (data, { rejectWithValue }) => {
    try {
      const response = await api.post('/blocks', data);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const updateBlock = createAsyncThunk(
  'blocks/updateBlock',
  async ({ id, data }, { rejectWithValue }) => {
    try {
      const response = await api.put(`/blocks/${id}`, data);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const deleteBlock = createAsyncThunk(
  'blocks/deleteBlock',
  async (id, { rejectWithValue }) => {
    try {
      const response = await api.delete(`/blocks/${id}`);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const copyDay = createAsyncThunk(
  'blocks/copyDay',
  async (data, { rejectWithValue }) => {
    try {
      const response = await api.post('/blocks/copy-day', data);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const clearDay = createAsyncThunk(
  'blocks/clearDay',
  async (data, { rejectWithValue }) => {
    try {
      const response = await api.post('/blocks/clear-day', data);
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const splitBlock = createAsyncThunk(
  'blocks/splitBlock',
  async ({ id, day }, { rejectWithValue }) => {
    try {
      const response = await api.post(`/blocks/${id}/split`, { day });
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

const blocksSlice = createSlice({
  name: 'blocks',
  initialState: {
    items: [],
    loading: false,
    error: null
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchBlocks.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchBlocks.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchBlocks.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      });
  }
});

export default blocksSlice.reducer;
