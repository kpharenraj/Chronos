import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { BLOCK_COLOR_VALUES } from '../../shared/blockColors.mjs';
import { validateBlockData } from '../src/controllers/blockController.js';
import { mapLegacyBlockColor, migrateBlockColors, runBlockColorsMigrationSafely } from '../src/migrations/blockColors.js';
import { templates } from '../src/utils/templates.js';

let mongo;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
}, 300_000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await mongoose.connection.db.collection('timeblocks').deleteMany({});
  await mongoose.connection.db.collection('migrations').deleteMany({});
});

describe('block color palette', () => {
  it('uses only palette colors for server templates', () => {
    for (const block of templates.student.blocks) {
      expect(BLOCK_COLOR_VALUES).toContain(block.color);
    }
  });

  it('accepts palette and legacy hex colors during block validation', () => {
    expect(validateBlockData({
      type: 'fixed',
      tasks: [],
      color: BLOCK_COLOR_VALUES[0]
    })).toBeNull();
    expect(validateBlockData({
      type: 'fixed',
      tasks: [],
      color: '#123abc'
    })).toBeNull();
    expect(validateBlockData({
      type: 'fixed',
      tasks: [],
      color: 'blue'
    })).toContain('valid hex');
  });

  it('maps legacy blue and orange colors using hue and lightness', () => {
    expect(mapLegacyBlockColor('#2196F3')).toBe('#1E40AF');
    expect(BLOCK_COLOR_VALUES).toContain(mapLegacyBlockColor('#FF9800'));
  });
});

describe('automatic block color migration', () => {
  it('migrates all users once and preserves existing legacyColor values', async () => {
    const collection = mongoose.connection.db.collection('timeblocks');
    const firstUser = new mongoose.Types.ObjectId();
    const secondUser = new mongoose.Types.ObjectId();
    await collection.insertMany([
      { user: firstUser, title: 'Blue', color: '#2196f3' },
      { user: secondUser, title: 'Orange', color: '#ff9800', legacyColor: '#saved-old' },
      { user: secondUser, title: 'Palette color', color: '#16A34A' }
    ]);

    const logger = { info: vi.fn() };
    const firstRun = await migrateBlockColors({ db: mongoose.connection.db, logger });
    expect(firstRun).toEqual({ changed: 2, alreadyRun: false });

    const blue = await collection.findOne({ title: 'Blue' });
    const orange = await collection.findOne({ title: 'Orange' });
    const green = await collection.findOne({ title: 'Palette color' });
    expect(blue.color).toBe('#1E40AF');
    expect(blue.legacyColor).toBe('#2196f3');
    expect(orange.legacyColor).toBe('#saved-old');
    expect(BLOCK_COLOR_VALUES).toContain(orange.color);
    expect(green.color).toBe('#16A34A');
    expect(green.legacyColor).toBeUndefined();

    const secondRun = await migrateBlockColors({ db: mongoose.connection.db, logger });
    expect(secondRun).toEqual({ changed: 0, alreadyRun: true });
  });

  it('logs a failed migration without propagating it to server startup', async () => {
    const error = new Error('database migration failure');
    const logger = { error: vi.fn() };
    const result = await runBlockColorsMigrationSafely(
      async () => { throw error; },
      logger
    );
    expect(result).toBeNull();
    expect(logger.error).toHaveBeenCalledWith(
      'Block color migration failed; continuing server startup',
      error
    );
  });
});
