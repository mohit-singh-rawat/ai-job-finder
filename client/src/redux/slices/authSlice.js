import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api, { errMsg } from '../../services/api';

const call = (name, url) => createAsyncThunk(`auth/${name}`, async (body, { rejectWithValue }) => {
  try { return (await api.post(url, body)).data; } catch (e) { return rejectWithValue(errMsg(e)); }
});
export const login = call('login', '/auth/login');
export const register = call('register', '/auth/register');
export const fetchMe = createAsyncThunk('auth/me', async (_, { rejectWithValue }) => {
  try { return (await api.get('/auth/me')).data; } catch (e) { return rejectWithValue(errMsg(e)); }
});

const slice = createSlice({
  name: 'auth',
  initialState: { user: null, token: localStorage.getItem('token'), loading: !!localStorage.getItem('token'), error: null },
  reducers: {
    logout(s) { s.user = null; s.token = null; localStorage.removeItem('token'); api.post('/auth/logout').catch(() => {}); },
  },
  extraReducers: (b) => {
    for (const t of [login, register]) {
      b.addCase(t.pending, (s) => { s.error = null; });
      b.addCase(t.fulfilled, (s, { payload }) => { s.user = payload.user; s.token = payload.token; s.loading = false; localStorage.setItem('token', payload.token); });
      b.addCase(t.rejected, (s, { payload }) => { s.error = payload; });
    }
    b.addCase(fetchMe.fulfilled, (s, { payload }) => { s.user = payload.user; s.loading = false; });
    b.addCase(fetchMe.rejected, (s) => { s.loading = false; s.token = null; localStorage.removeItem('token'); });
  },
});
export const { logout } = slice.actions;
export default slice.reducer;