import cors from 'cors';
import express from 'express';
import authRoutes from './routes/authRoutes.js';
import blockRoutes from './routes/blockRoutes.js';
import goalRoutes from './routes/goalRoutes.js';
import logRoutes from './routes/logRoutes.js';
import pomodoroRoutes from './routes/pomodoroRoutes.js';
import pushRoutes from './routes/pushRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import sessionRoutes from './routes/sessionRoutes.js';
import statsRoutes from './routes/statsRoutes.js';
import templateRoutes from './routes/templateRoutes.js';
import todoRoutes from './routes/todoRoutes.js';
import timeRoutes from './routes/timeRoutes.js';

const app = express();
const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.includes(origin));
  }
}));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/blocks', blockRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/pomodoro', pomodoroRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/logs', logRoutes);
app.use('/api/todos', todoRoutes);
app.use('/api/goals', goalRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/time', timeRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || err.statusCode || 500).json({
    error: err.message || 'Internal Server Error'
  });
});

export default app;
