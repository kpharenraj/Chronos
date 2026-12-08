import 'dotenv/config';
import { connectDB } from './config/db.js';
import app from './app.js';
import { NotificationLog, PushSubscription } from './models/index.js';
import { startPushScheduler } from './services/pushScheduler.js';
import { runBlockColorsMigrationSafely } from './migrations/blockColors.js';
const port = process.env.PORT || 5000;

async function startServer() {
  await connectDB();
  await Promise.all([
    PushSubscription.createIndexes(),
    NotificationLog.createIndexes()
  ]);
  await runBlockColorsMigrationSafely();
  startPushScheduler();
  app.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exitCode = 1;
});
