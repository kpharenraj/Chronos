import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/auth/authSlice.js';
import blocksReducer from '../features/blocks/blocksSlice.js';
import goalsReducer from '../features/goals/goalsSlice.js';
import logsReducer from '../features/logs/logsSlice.js';
import reportsReducer from '../features/reports/reportsSlice.js';
import todosReducer from '../features/todos/todosSlice.js';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    blocks: blocksReducer,
    logs: logsReducer,
    todos: todosReducer,
    goals: goalsReducer,
    reports: reportsReducer
  }
});
