import 'dotenv/config';
import mongoose from 'mongoose';
import { DateTime } from 'luxon';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dateFields = [
  { collection: 'todos', field: 'dueDate' },
  { collection: 'goals', field: 'deadline' }
];

export async function migrateDateOnly({
  database = mongoose.connection.db,
  dryRun = false
} = {}) {
  if (!database) {
    throw new Error('A connected MongoDB database is required');
  }

  const counts = {};
  for (const { collection: collectionName, field } of dateFields) {
    const collection = database.collection(collectionName);
    const cursor = collection.find({ [field]: { $type: 'date' } }, {
      projection: { _id: 1, [field]: 1 }
    });
    const operations = [];

    for await (const document of cursor) {
      const date = DateTime.fromJSDate(document[field], { zone: 'utc' }).toISODate();
      operations.push({
        updateOne: {
          filter: { _id: document._id, [field]: { $type: 'date' } },
          update: { $set: { [field]: date } }
        }
      });
    }

    counts[collectionName] = operations.length;
    if (!dryRun && operations.length > 0) {
      await collection.bulkWrite(operations, { ordered: false });
    }
  }
  return { dryRun, ...counts };
}

async function run() {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is required');
  }
  await mongoose.connect(process.env.MONGO_URI);
  const result = await migrateDateOnly({ dryRun: process.argv.includes('--dry-run') });
  console.log(JSON.stringify(result));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  run()
    .catch((error) => {
      console.error(`Date-only migration failed: ${error.message}`);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
