import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import api from '../../api/axios.js';

function getErrorMessage(error) {
  return error.response?.data?.message || error.message || 'Request failed';
}

export const fetchStats = createAsyncThunk(
  'reports/fetchStats',
  async ({ from, to } = {}, { rejectWithValue }) => {
    try {
      const response = await api.get('/stats', { params: { from, to } });
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const fetchReports = fetchStats;

export const fetchReviews = createAsyncThunk(
  'reports/fetchReviews',
  async ({ from, to } = {}, { rejectWithValue }) => {
    try {
      const response = await api.get('/reviews', { params: { from, to } });
      return response.data;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

const reportsSlice = createSlice({
  name: 'reports',
  initialState: {
    data: null,
    heatmapData: null,
    reviews: [],
    loading: false,
    heatmapLoading: false,
    reviewsLoading: false,
    error: null,
    heatmapError: null,
    reviewsError: null
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchStats.pending, (state, action) => {
        if (action.meta.arg?.forHeatmap) {
          state.heatmapLoading = true;
          state.heatmapError = null;
        } else {
          state.loading = true;
          state.error = null;
        }
      })
      .addCase(fetchStats.fulfilled, (state, action) => {
        if (action.meta.arg?.forHeatmap) {
          state.heatmapLoading = false;
          state.heatmapData = action.payload;
        } else {
          state.loading = false;
          state.data = action.payload;
        }
      })
      .addCase(fetchStats.rejected, (state, action) => {
        const message = action.payload || action.error.message;
        if (action.meta.arg?.forHeatmap) {
          state.heatmapLoading = false;
          state.heatmapError = message;
        } else {
          state.loading = false;
          state.error = message;
        }
      })
      .addCase(fetchReviews.pending, (state) => {
        state.reviewsLoading = true;
        state.reviewsError = null;
      })
      .addCase(fetchReviews.fulfilled, (state, action) => {
        state.reviewsLoading = false;
        state.reviews = action.payload;
      })
      .addCase(fetchReviews.rejected, (state, action) => {
        state.reviewsLoading = false;
        state.reviewsError = action.payload || action.error.message;
      });
  }
});

export default reportsSlice.reducer;
