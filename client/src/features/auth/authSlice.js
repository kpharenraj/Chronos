import { createSlice } from '@reduxjs/toolkit';

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    data: null,
    loading: false,
    error: null
  },
  reducers: {}
});

export default authSlice.reducer;
