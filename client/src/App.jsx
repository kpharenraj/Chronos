import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import Layout from './components/Layout.jsx';
import GuestRoute from './components/GuestRoute.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { fetchMe } from './features/auth/authSlice.js';
import Goals from './pages/Goals.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import Reports from './pages/Reports.jsx';
import Settings from './pages/Settings.jsx';
import Timetable from './pages/Timetable.jsx';
import Todos from './pages/Todos.jsx';
import Today from './pages/Today.jsx';
import { startServerClock, stopServerClock } from './utils/serverClock.js';

export default function App() {
  const dispatch = useDispatch();
  const userId = useSelector((state) => state.auth.data?._id);
  const started = useRef(false);
  const [checkingSession, setCheckingSession] = useState(
    () => Boolean(localStorage.getItem('token'))
  );

  useEffect(() => {
    if (started.current) {
      return;
    }
    started.current = true;

    if (localStorage.getItem('token')) {
      dispatch(fetchMe()).finally(() => setCheckingSession(false));
    }
  }, [dispatch]);

  useEffect(() => {
    if (userId) {
      startServerClock();
      return () => stopServerClock();
    }
    stopServerClock();
    return undefined;
  }, [userId]);

  if (checkingSession) {
    return (
      <Box
        sx={{
          minHeight: '100vh',
          '@supports (height: 100dvh)': { minHeight: '100dvh' },
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        <CircularProgress aria-label="Restoring session" />
      </Box>
    );
  }

  return (
    <Routes>
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<Today />} />
          <Route path="timetable" element={<Timetable />} />
          <Route path="todos" element={<Todos />} />
          <Route path="goals" element={<Goals />} />
          <Route path="reports" element={<Reports />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
