import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api, { errMsg } from '../../services/api';

const urls = { all: '/jobs', new: '/jobs/today', top: '/jobs/top-matches' };
export const fetchJobs = createAsyncThunk('jobs/fetch', async ({ tab, params }, { rejectWithValue }) => {
  try {
    const clean = Object.fromEntries(Object.entries(params)
      .filter(([key, value]) => key !== 'sort' && value !== '' && value != null && (!Array.isArray(value) || value.length))
      .map(([key, value]) => [key, Array.isArray(value) ? value.join(',') : value]));
    return (await api.get(urls[tab], { params: clean })).data;
  } catch (e) { return rejectWithValue(errMsg(e)); }
});

export default createSlice({
  name: 'jobs',
  initialState: { items: [], total: 0, pages: 1, loading: false, error: null },
  reducers: {},
  extraReducers: (b) => b
    .addCase(fetchJobs.pending, (s) => { s.loading = true; s.error = null; })
    .addCase(fetchJobs.fulfilled, (s, { payload }) => { s.loading = false; s.items = payload.items; s.total = payload.total; s.pages = payload.pages; })
    .addCase(fetchJobs.rejected, (s, { payload }) => { s.loading = false; s.error = payload; }),
}).reducer;