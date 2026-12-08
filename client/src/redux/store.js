// TODO: Configure the Redux store.
import { configureStore } from '@reduxjs/toolkit';
import auth from './slices/authSlice';
import jobs from './slices/jobsSlice';

export default configureStore({ reducer: { auth, jobs } });