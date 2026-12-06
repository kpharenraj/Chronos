import { useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import Layout from './components/Layout.jsx';
import GuestRoute from './components/GuestRoute.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { fetchMe } from './features/auth/authSlice.js';
import GoalsPage from './pages/GoalsPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import TimetablePage from './pages/TimetablePage.jsx';
import TodosPage from './pages/TodosPage.jsx';
import TodayPage from './pages/TodayPage.jsx';

export default function App() {
  const dispatch = useDispatch();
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

  if (checkingSession) {
    return (
      <Box
        sx={{
          minHeight: '100vh',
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
          <Route index element={<TodayPage />} />
          <Route path="timetable" element={<TimetablePage />} />
          <Route path="todos" element={<TodosPage />} />
          <Route path="goals" element={<GoalsPage />} />
          <Route path="reports" element={<ReportsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
