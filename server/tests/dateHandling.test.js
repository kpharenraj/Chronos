import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app.js';
import { migrateDateOnly } from '../scripts/migrate-date-only.js';
import { BlockLog, TimeBlock, User } from '../src/models/index.js';
import {
  addDays,
  dateRange,
  isValidDateStr,
  isValidTimezone,
  nowMinutesIn,
  todayIn,
  weekdayOf
} from '../src/utils/dates.js';

let mongo;
let token;
let user;
const originalTimezone = process.env.TZ;

function auth() {
  return { Authorization: `Bearer ${token}` };
}

async function createBlock({ date, startTime = '17:00', endTime = '18:00' } = {}) {
  return TimeBlock.create({
    user: user._id,
    title: 'Scheduled block',
    startTime,
    endTime,
    category: 'Study',
    daysOfWeek: [weekdayOf(date)]
  });
}

async function fetchDayStats(date) {
  const response = await request(app)
    .get('/api/stats')
    .set(auth())
    .query({ from: date, to: date });
  expect(response.status).toBe(200);
  return response.body;
}

beforeAll(async () => {
  process.env.JWT_SECRET = 'date-test-secret';
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all([User.syncIndexes(), TimeBlock.syncIndexes(), BlockLog.syncIndexes()]);
}, 300_000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
  if (originalTimezone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimezone;
});

beforeEach(async () => {
  await Promise.all([
    BlockLog.deleteMany({}),
    TimeBlock.deleteMany({}),
    User.deleteMany({})
  ]);
  user = await User.create({
    name: 'Date User',
    email: 'date-user@example.test',
    password: 'not-used',
    timezone: 'Asia/Kolkata'
  });
  token = jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('date utilities', () => {
  it('uses the user timezone for today and minutes, and calendar strings for weekdays', () => {
    const justBeforeIstMidnight = new Date('2026-12-07T18:29:00.000Z');
    const afterIstMidnight = new Date('2026-12-07T19:00:00.000Z');
    expect(todayIn('Asia/Kolkata', justBeforeIstMidnight)).toBe('2026-12-07');
    expect(todayIn('Asia/Kolkata', afterIstMidnight)).toBe('2026-12-08');
    expect(nowMinutesIn('Asia/Kolkata', afterIstMidnight)).toBe(30);

    for (const timezone of ['UTC', 'Asia/Kolkata', 'America/New_York']) {
      process.env.TZ = timezone;
      expect(weekdayOf('2026-12-06')).toBe(0);
    }
  });

  it('validates date strings and handles inclusive ranges across DST calendar dates', () => {
    expect(isValidDateStr('2026-02-29')).toBe(false);
    expect(isValidDateStr('2026-12-08')).toBe(true);
    process.env.TZ = 'America/New_York';
    expect(dateRange('2026-03-08', '2026-03-08')).toEqual(['2026-03-08']);
    expect(dateRange('2026-11-01', '2026-11-02')).toEqual([
      '2026-11-01',
      '2026-11-02'
    ]);
    expect(addDays('2026-12-07', 1)).toBe('2026-12-08');
    expect(() => dateRange('2026-12-09', '2026-12-08')).toThrow();
    expect(() => dateRange('2025-01-01', '2026-01-02')).toThrow();
    expect(isValidTimezone('Not/A_Zone')).toBe(false);
  });
});

describe('timezone-aware API behavior', () => {
  it('returns timezone metadata and accepts only valid timezone updates', async () => {
    expect(user.timeFormat).toBe('12h');
    expect(user.themeMode).toBe('system');
    const invalidRegistration = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Invalid Zone',
        email: 'invalid-zone@example.test',
        password: 'password123',
        timezone: 'Not/A_Zone'
      });
    expect(invalidRegistration.status).toBe(400);

    const registered = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Timezone Login',
        email: 'timezone-login@example.test',
        password: 'password123',
        timezone: 'Asia/Kolkata'
      });
    expect(registered.status).toBe(201);
    expect(registered.body.user.timezone).toBe('Asia/Kolkata');
    expect(registered.body.user.themeMode).toBe('system');

    const login = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'timezone-login@example.test',
        password: 'password123',
        timezone: 'America/New_York'
      });
    expect(login.status).toBe(200);
    expect(login.body.user.timezone).toBe('America/New_York');

    const invalid = await request(app)
      .patch('/api/auth/timezone')
      .set(auth())
      .send({ timezone: 'Not/A_Zone' });
    expect(invalid.status).toBe(400);

    const updated = await request(app)
      .patch('/api/auth/timezone')
      .set(auth())
      .send({ timezone: 'America/New_York' });
    expect(updated.status).toBe(200);
    expect(updated.body.user.timezone).toBe('America/New_York');

    const currentUser = await request(app).get('/api/auth/me').set(auth());
    expect(currentUser.body.user.timezone).toBe('America/New_York');

    const invalidPreference = await request(app)
      .patch('/api/auth/preferences')
      .set(auth())
      .send({ timeFormat: 'locale' });
    expect(invalidPreference.status).toBe(400);

    const updatedPreference = await request(app)
      .patch('/api/auth/preferences')
      .set(auth())
      .send({ timeFormat: '24h' });
    expect(updatedPreference.status).toBe(200);
    expect(updatedPreference.body.user.timeFormat).toBe('24h');

    const invalidThemeMode = await request(app)
      .patch('/api/auth/preferences')
      .set(auth())
      .send({ themeMode: 'automatic' });
    expect(invalidThemeMode.status).toBe(400);

    const updatedThemeMode = await request(app)
      .patch('/api/auth/preferences')
      .set(auth())
      .send({ themeMode: 'dark' });
    expect(updatedThemeMode.status).toBe(200);
    expect(updatedThemeMode.body.user.themeMode).toBe('dark');
    const userWithTheme = await request(app).get('/api/auth/me').set(auth());
    expect(userWithTheme.body.user.themeMode).toBe('dark');

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T19:00:00.000Z'));
    const currentTime = await request(app).get('/api/time').set(auth());
    expect(currentTime.status).toBe(200);
    expect(currentTime.body).toEqual({
      now: '2026-12-07T19:00:00.000Z',
      today: '2026-12-07',
      timezone: 'America/New_York'
    });
  });

  it('keeps stats identical across server TZ settings for the same user', async () => {
    const instant = new Date('2026-12-07T19:00:00.000Z');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(instant);
    const date = '2026-12-08';
    await createBlock({ date });
    const results = [];

    for (const timezone of ['UTC', 'Asia/Kolkata', 'America/New_York']) {
      process.env.TZ = timezone;
      results.push(await fetchDayStats(date));
    }

    expect(results[0]).toEqual(results[1]);
    expect(results[1]).toEqual(results[2]);
    expect(results[0].today).toBe(date);
    expect(results[0].timezone).toBe('Asia/Kolkata');
  });

  it('marks a block missed only after its end in the saved timezone', async () => {
    const date = '2026-12-08';
    await createBlock({ date });
    vi.useFakeTimers({ toFake: ['Date'] });

    vi.setSystemTime(new Date('2026-12-08T12:29:00.000Z'));
    expect((await fetchDayStats(date)).daily[0].missed).toBe(0);

    vi.setSystemTime(new Date('2026-12-08T12:31:00.000Z'));
    expect((await fetchDayStats(date)).daily[0].missed).toBe(1);
  });

  it('continues yesterday’s streak at 00:10 when today has not finished', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-08T18:40:00.000Z'));
    const yesterday = '2026-12-08';
    const today = '2026-12-09';
    const yesterdayWeekday = weekdayOf(yesterday);
    const oldBlocks = await TimeBlock.create(Array.from({ length: 10 }, (_, index) => ({
      user: user._id,
      title: `Yesterday ${index}`,
      startTime: '08:00',
      endTime: '09:00',
      category: 'Study',
      daysOfWeek: [yesterdayWeekday]
    })));
    await TimeBlock.create({
      user: user._id,
      title: 'Later today',
      startTime: '18:00',
      endTime: '19:00',
      category: 'Study',
      daysOfWeek: [weekdayOf(today)]
    });
    await BlockLog.create(oldBlocks.slice(0, 7).map((block) => ({
      user: user._id,
      date: yesterday,
      block: block._id,
      status: 'done'
    })));

    const response = await request(app).get('/api/stats').set(auth());
    expect(response.status).toBe(200);
    expect(response.body.today).toBe(today);
    expect(response.body.streak.current).toBe(1);
  });

  it('rejects invalid and over-future log and review dates', async () => {
    const block = await createBlock({ date: '2026-12-08' });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T19:00:00.000Z'));

    const invalidReview = await request(app)
      .put('/api/reviews')
      .set(auth())
      .send({ date: '2026-02-30', rating: 4 });
    expect(invalidReview.status).toBe(400);

    const futureLog = await request(app)
      .put('/api/logs')
      .set(auth())
      .send({ date: '2026-12-10', block: block._id, status: 'done' });
    expect(futureLog.status).toBe(400);

    const allowedTomorrow = await request(app)
      .put('/api/reviews')
      .set(auth())
      .send({ date: '2026-12-09', rating: 4 });
    expect(allowedTomorrow.status).toBe(200);
    expect(allowedTomorrow.body.date).toBe('2026-12-09');
  });

  it('accepts and returns todo and goal date-only strings', async () => {
    const todo = await request(app)
      .post('/api/todos')
      .set(auth())
      .send({ title: 'Today task', dueDate: '2026-12-08' });
    expect(todo.status).toBe(201);
    expect(todo.body.dueDate).toBe('2026-12-08');

    const invalidTodo = await request(app)
      .post('/api/todos')
      .set(auth())
      .send({ title: 'Bad date', dueDate: '2026-02-30' });
    expect(invalidTodo.status).toBe(400);

    const goal = await request(app)
      .post('/api/goals')
      .set(auth())
      .send({ title: 'Deadline', target: 1, deadline: '2026-12-08' });
    expect(goal.status).toBe(201);
    expect(goal.body.deadline).toBe('2026-12-08');
  });
});

describe('date-only migration', () => {
  it('is idempotent, converts audited UTC dates, and leaves dry-runs unchanged', async () => {
    await mongoose.connection.db.collection('todos').insertOne({
      user: user._id,
      title: 'Legacy due date',
      dueDate: new Date('2026-12-08T00:00:00.000Z')
    });
    await mongoose.connection.db.collection('goals').insertOne({
      user: user._id,
      title: 'Legacy deadline',
      deadline: new Date('2026-12-10T00:00:00.000Z')
    });

    const preview = await migrateDateOnly({ dryRun: true });
    expect(preview).toMatchObject({ todos: 1, goals: 1, dryRun: true });
    expect((await mongoose.connection.db.collection('todos')
      .findOne({ title: 'Legacy due date' })).dueDate).toBeInstanceOf(Date);

    const migrated = await migrateDateOnly();
    expect(migrated).toMatchObject({ todos: 1, goals: 1, dryRun: false });
    expect(await migrateDateOnly()).toMatchObject({ todos: 0, goals: 0 });
    expect((await mongoose.connection.db.collection('todos')
      .findOne({ title: 'Legacy due date' })).dueDate).toBe('2026-12-08');
  });
});
