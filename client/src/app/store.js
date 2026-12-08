import { combineReducers, configureStore } from '@reduxjs/toolkit';
import authReducer, { logout } from '../features/auth/authSlice.js';
import blocksReducer from '../features/blocks/blocksSlice.js';
import goalsReducer from '../features/goals/goalsSlice.js';
import logsReducer from '../features/logs/logsSlice.js';
import pomodoroReducer from '../features/pomodoro/pomodoroSlice.js';
import reportsReducer from '../features/reports/reportsSlice.js';
import sessionsReducer from '../features/sessions/sessionsSlice.js';
import todosReducer from '../features/todos/todosSlice.js';

const appReducer = combineReducers({
  auth: authReducer,
  blocks: blocksReducer,
  logs: logsReducer,
  todos: todosReducer,
  goals: goalsReducer,
  reports: reportsReducer,
  sessions: sessionsReducer,
  pomodoro: pomodoroReducer
});

function rootReducer(state, action) {
  if (logout.fulfilled.match(action)) {
    state = undefined;
  }
  return appReducer(state, action);
}

export const store = configureStore({ reducer: rootReducer });
