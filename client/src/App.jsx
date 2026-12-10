import { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchMe } from './redux/slices/authSlice';
import ProtectedRoute from './routes/ProtectedRoute';
import Layout from './components/layout/Layout';
import Auth from './pages/Auth/Auth';
import Recover from './pages/Auth/Recover';
import Dashboard from './pages/Dashboard/Dashboard';
import Portfolio from './pages/Portfolio/Portfolio';
import Profile from './pages/Profile/Profile';
import Jobs from './pages/Jobs/Jobs';
import InternationalJobs from './pages/Jobs/InternationalJobs';
import JobDetails from './pages/JobDetails/JobDetails';
import SavedJobs from './pages/SavedJobs/SavedJobs';
import Applications from './pages/Applications/Applications';
import Notifications from './pages/Notifications/Notifications';
import SettingsAI from './pages/Settings/SettingsAI';
import SettingsSearch from './pages/Settings/SettingsSearch';

function JobsRoute() {
  const location = useLocation();
  return <Jobs key={location.search} />;
}

export default function App() {
  const d = useDispatch();
  const { token } = useSelector((s) => s.auth);
  useEffect(() => { if (token) d(fetchMe()); }, []); // eslint-disable-line

  return (
    <Routes>
      <Route path="/login" element={<Auth mode="login" />} />
      <Route path="/register" element={<Auth mode="register" />} />
      <Route path="/forgot-password" element={<Recover mode="forgot" />} />
      <Route path="/reset-password" element={<Recover mode="reset" />} />
      <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/portfolio" element={<Portfolio />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/jobs" element={<JobsRoute />} />
        <Route path="/jobs/international" element={<InternationalJobs />} />
        <Route path="/jobs/:id" element={<JobDetails />} />
        <Route path="/saved-jobs" element={<SavedJobs />} />
        <Route path="/applications" element={<Applications />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/settings/ai" element={<SettingsAI />} />
        <Route path="/settings/search" element={<SettingsSearch />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}