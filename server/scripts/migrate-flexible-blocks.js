import 'dotenv/config';
import mongoose from 'mongoose';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { TaskSession, TimeBlock } from '../src/models/index.js';

export async function migrateFlexibleBlocks({ dryRun = false } = {}) {
  const missingFields = {
    $or: [
      { type: { $exists: false } },
      { tasks: { $exists: false } }
    ]
  };
  const changed = await TimeBlock.countDocuments(missingFields);
  if (!dryRun) {
    await TimeBlock.updateMany(
      { type: { $exists: false } },
      { $set: { type: 'fixed' } }
    );
    await TimeBlock.updateMany(
      { tasks: { $exists: false } },
      { $set: { tasks: [] } }
    );
    await Promise.all([TimeBlock.syncIndexes(), TaskSession.syncIndexes()]);
  }
  console.log(`${dryRun ? 'Would change' : 'Changed'} ${changed} TimeBlock document(s)`);
  return changed;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { MONGO_URI } = process.env;
  if (!MONGO_URI) {
    throw new Error('MONGO_URI is not configured');
  }
  await mongoose.connect(MONGO_URI);
  try {
    await migrateFlexibleBlocks({ dryRun: process.argv.includes('--dry-run') });
  } finally {
    await mongoose.disconnect();
  }
}
