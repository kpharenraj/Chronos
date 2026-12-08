import mongoose from 'mongoose';
import { BLOCK_COLOR_SWATCHES, BLOCK_COLOR_VALUES } from '../../../shared/blockColors.mjs';

const migrationId = 'block-colors-v1';
const lockId = `${migrationId}:lock`;
const lockLifetimeMs = 10 * 60 * 1000;

function parseHex(color) {
  if (typeof color !== 'string') return null;
  const match = /^#([\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.exec(color.trim());
  if (!match) return null;
  const rgb = match[1].length === 3 || match[1].length === 4
    ? [...match[1]].slice(0, 3).map((digit) => `${digit}${digit}`).join('')
    : match[1];
  return [0, 2, 4].map((index) => parseInt(rgb.slice(index, index + 2), 16) / 255);
}

function toHsl([red, green, blue]) {
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  const lightness = (max + min) / 2;
  if (delta === 0) return { hue: 0, saturation: 0, lightness };

  const saturation = delta / (1 - Math.abs((2 * lightness) - 1));
  let hue;
  if (max === red) hue = ((green - blue) / delta) % 6;
  else if (max === green) hue = ((blue - red) / delta) + 2;
  else hue = ((red - green) / delta) + 4;
  return { hue: (hue * 60 + 360) % 360, saturation, lightness };
}

const chromaticSwatches = BLOCK_COLOR_SWATCHES
  .filter(({ value }) => !['#FFFFFF', '#111111'].includes(value))
  .map((swatch) => ({ ...swatch, hsl: toHsl(parseHex(swatch.value)) }));

function isPaletteColor(color) {
  return BLOCK_COLOR_VALUES.some((value) => value.toUpperCase() === color.toUpperCase());
}

export function mapLegacyBlockColor(color) {
  if (typeof color !== 'string' || isPaletteColor(color)) return color;
  const rgb = parseHex(color);
  if (!rgb) return color;
  const source = toHsl(rgb);
  if (source.saturation < 0.08) {
    return source.lightness > 0.5 ? '#FFFFFF' : '#111111';
  }
  if (source.hue >= 200 && source.hue < 255) return '#1E40AF';

  return chromaticSwatches.reduce((nearest, swatch) => {
    const hueDifference = Math.abs(source.hue - swatch.hsl.hue);
    const circularHueDifference = Math.min(hueDifference, 360 - hueDifference) / 180;
    const lightnessDifference = Math.abs(source.lightness - swatch.hsl.lightness);
    const distance = Math.hypot(circularHueDifference, lightnessDifference * 0.1);
    return distance < nearest.distance
      ? { color: swatch.value, distance }
      : nearest;
  }, { color: '#1E40AF', distance: Number.POSITIVE_INFINITY }).color;
}

async function acquireLock(collection, owner) {
  const staleBefore = new Date(Date.now() - lockLifetimeMs);
  await collection.deleteOne({ _id: lockId, lockedAt: { $lt: staleBefore } });
  try {
    await collection.insertOne({
      _id: lockId,
      owner,
      lockedAt: new Date()
    });
    return true;
  } catch (error) {
    if (error.code === 11000) return false;
    throw error;
  }
}

export async function migrateBlockColors({
  db = mongoose.connection.db,
  logger = console
} = {}) {
  if (!db) throw new Error('MongoDB must be connected before migrating block colors');

  const migrations = db.collection('migrations');
  const complete = await migrations.findOne({ _id: migrationId, completedAt: { $exists: true } });
  if (complete) return { changed: 0, alreadyRun: true };

  const owner = `${process.pid}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
  if (!await acquireLock(migrations, owner)) {
    return { changed: 0, skipped: true };
  }

  const heartbeat = setInterval(() => {
    void migrations.updateOne(
      { _id: lockId, owner },
      { $set: { lockedAt: new Date() } }
    ).catch((error) => logger.error('Could not renew the block color migration lock', error));
  }, Math.floor(lockLifetimeMs / 3));
  heartbeat.unref?.();

  try {
    const checkedAgain = await migrations.findOne({
      _id: migrationId,
      completedAt: { $exists: true }
    });
    if (checkedAgain) return { changed: 0, alreadyRun: true };

    const blocks = db.collection('timeblocks');
    let changed = 0;
    const cursor = blocks.find({
      color: { $type: 'string', $nin: BLOCK_COLOR_VALUES }
    });
    for await (const block of cursor) {
      if (isPaletteColor(block.color)) continue;
      const color = mapLegacyBlockColor(block.color);
      if (color === block.color) continue;
      const update = { color };
      if (!Object.hasOwn(block, 'legacyColor')) update.legacyColor = block.color;
      const result = await blocks.updateOne(
        { _id: block._id, color: block.color },
        { $set: update }
      );
      changed += result.modifiedCount;
    }

    await migrations.updateOne(
      { _id: migrationId },
      { $set: { completedAt: new Date(), changedCount: changed } },
      { upsert: true }
    );
    logger.info(`Block color migration changed ${changed} documents`);
    return { changed, alreadyRun: false };
  } finally {
    clearInterval(heartbeat);
    await migrations.deleteOne({ _id: lockId, owner });
  }
}

export async function runBlockColorsMigrationSafely(
  migration = migrateBlockColors,
  logger = console
) {
  try {
    return await migration();
  } catch (error) {
    logger.error('Block color migration failed; continuing server startup', error);
    return null;
  }
}
