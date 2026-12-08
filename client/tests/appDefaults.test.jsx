// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import { cleanup, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import App from '../src/App.jsx';
import ErrorBoundary from '../src/components/ErrorBoundary.jsx';
import ThemeModeProvider from '../src/components/ThemeModeProvider.jsx';
import authReducer from '../src/features/auth/authSlice.js';
import blocksReducer from '../src/features/blocks/blocksSlice.js';
import goalsReducer from '../src/features/goals/goalsSlice.js';
import logsReducer from '../src/features/logs/logsSlice.js';
import pomodoroReducer from '../src/features/pomodoro/pomodoroSlice.js';
import reportsReducer from '../src/features/reports/reportsSlice.js';
import sessionsReducer from '../src/features/sessions/sessionsSlice.js';
import todosReducer from '../src/features/todos/todosSlice.js';
import { todayStr, weekdayOf } from '../src/utils/time.js';
import { DEFAULT_TIMEZONE } from '../src/utils/time.js';

vi.mock('../src/components/ProtectedRoute.jsx', async () => {
  const { Outlet } = await import('react-router-dom');
  return { default: () => <Outlet /> };
});

vi.mock('../src/api/axios.js', () => ({
  default: {
    get: vi.fn((path) => {
      if (path === '/blocks') {
        return Promise.resolve({
          data: [{
            _id: 'legacy-block',
            title: 'Legacy schedule',
            startTime: '00:00',
            endTime: '23:59',
            category: 'Leisure',
            type: 'fixed',
            daysOfWeek: [weekdayOf(todayStr(DEFAULT_TIMEZONE))]
          }]
        });
      }
      if (path === '/time') {
        return Promise.resolve({
          data: {
            now: new Date().toISOString(),
            today: todayStr(DEFAULT_TIMEZONE),
            timezone: DEFAULT_TIMEZONE
          }
        });
      }
      if (path === '/pomodoro') {
        return Promise.resolve({ data: { counts: [] } });
      }
      return Promise.resolve({ data: [] });
    }),
    post: vi.fn().mockResolvedValue({ data: {} }),
    put: vi.fn().mockResolvedValue({ data: {} }),
    patch: vi.fn().mockResolvedValue({ data: {} }),
    delete: vi.fn().mockResolvedValue({ data: {} })
  }
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

function makeStore() {
  return configureStore({
    reducer: {
      auth: authReducer,
      blocks: blocksReducer,
      goals: goalsReducer,
      logs: logsReducer,
      pomodoro: pomodoroReducer,
      reports: reportsReducer,
      sessions: sessionsReducer,
      todos: todosReducer
    },
    preloadedState: {
      auth: {
        data: { _id: 'legacy-user', name: 'Legacy user' },
        loading: false,
        error: null,
        timezoneSaving: false,
        timezoneError: null,
        preferencesSaving: false,
        preferencesError: null
      },
      blocks: {
        items: [{
          _id: 'legacy-block',
          title: 'Legacy schedule',
          startTime: '00:00',
          endTime: '23:59',
          category: 'Leisure',
          type: 'fixed',
          daysOfWeek: [weekdayOf(todayStr(DEFAULT_TIMEZONE))]
        }],
        loading: false,
        error: null
      }
    }
  });
}

describe('legacy account defaults', () => {
  it('renders the app with empty storage and no timezone or timeFormat fields', async () => {
    localStorage.clear();
    render(
      <Provider store={makeStore()}>
        <ThemeModeProvider>
          <MemoryRouter initialEntries={['/']}>
            <ErrorBoundary>
              <App />
            </ErrorBoundary>
          </MemoryRouter>
        </ThemeModeProvider>
      </Provider>
    );

    expect(await screen.findByRole('heading', { name: "Today's timeline" })).toBeTruthy();
    expect(screen.queryByText('Chronos hit a snag')).toBeNull();
  });

  it('logs the error and component stack and displays details in development', () => {
    const error = new Error('test render failure');
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    function BrokenView() {
      throw error;
    }

    render(
      <ErrorBoundary>
        <BrokenView />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert').textContent).toBe('test render failure');
    expect(consoleError).toHaveBeenCalledWith(
      'ErrorBoundary caught an error:',
      error,
      expect.stringContaining('BrokenView')
    );
  });
});
