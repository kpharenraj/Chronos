import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app.js';
import { migrateFlexibleBlocks } from '../scripts/migrate-flexible-blocks.js';
import {
  BlockLog,
  Goal,
  PomodoroSession,
  TaskSession,
  TimeBlock,
  Todo,
  User
} from '../src/models/index.js';

let mongo;
let token;
let user;
let otherToken;
let otherUser;

function auth(value = token) {
  return { Authorization: `Bearer ${value}` };
}

function currentDate() {
  return new Date().toISOString().slice(0, 10);
}

function currentWeekday() {
  return new Date().getUTCDay();
}

async function createUser(name) {
  return User.create({
    name,
    email: `${name.toLowerCase()}@example.test`,
    password: 'hashed-password'
  });
}

async function createFlexibleBlock(options = {}) {
  const date = options.date || currentDate();
  const weekday = options.weekday ?? currentWeekday();
  const response = await request(app)
    .post('/api/blocks')
    .set(auth(options.token || token))
    .send({
      title: options.title || 'Flexible block',
      startTime: options.startTime || '08:00',
      endTime: options.endTime || '10:00',
      category: options.category || 'Study',
      daysOfWeek: [weekday],
      type: 'flexible',
      tasks: options.tasks || [
        { title: 'First task', minutes: 30, category: 'Fitness' },
        { title: 'Second task', minutes: 30, category: 'Study' }
      ]
    });
  expect(response.status).toBe(201);
  return response.body;
}

async function startTask(block, taskIndex = 0, date = currentDate(), value = token) {
  return request(app)
    .post('/api/sessions/start')
    .set(auth(value))
    .send({ date, block: block._id, taskId: block.tasks[taskIndex]._id });
}

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret';
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all([
    User.syncIndexes(),
    TimeBlock.syncIndexes(),
    BlockLog.syncIndexes(),
    TaskSession.syncIndexes(),
    PomodoroSession.syncIndexes()
  ]);
}, 300_000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([
    BlockLog.deleteMany({}),
    TaskSession.deleteMany({}),
    TimeBlock.deleteMany({}),
    Todo.deleteMany({}),
    Goal.deleteMany({}),
    PomodoroSession.deleteMany({}),
    User.deleteMany({})
  ]);
  user = await createUser('First');
  otherUser = await createUser('Second');
  token = jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET);
  otherToken = jwt.sign({ sub: otherUser._id.toString() }, process.env.JWT_SECRET);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('flexible block validation', () => {
  it('rejects over-allocation with both minute totals and allows under-allocation', async () => {
    const over = await request(app)
      .post('/api/blocks')
      .set(auth())
      .send({
        title: 'Over',
        startTime: '08:00',
        endTime: '09:00',
        daysOfWeek: [currentWeekday()],
        type: 'flexible',
        tasks: [{ title: 'Long task', minutes: 65 }]
      });
    expect(over.status).toBe(400);
    expect(over.body.message).toContain('65');
    expect(over.body.message).toContain('60');

    const under = await request(app)
      .post('/api/blocks')
      .set(auth())
      .send({
        title: 'Under',
        startTime: '08:00',
        endTime: '10:00',
        daysOfWeek: [currentWeekday()],
        category: 'Study',
        type: 'flexible',
        tasks: [{ title: 'Short task', minutes: 20 }]
      });
    expect(under.status).toBe(201);
    expect(under.body.tasks[0].category).toBe('Study');

    const updated = await request(app)
      .put(`/api/blocks/${under.body._id}`)
      .set(auth())
      .send({ tasks: [{ title: 'Too long', minutes: 125 }] });
    expect(updated.status).toBe(400);
    expect(updated.body.message).toContain('125');
    expect(updated.body.message).toContain('120');
  });

  it('rejects tasks on fixed blocks and enforces overlap for flexible blocks', async () => {
    const fixed = await request(app)
      .post('/api/blocks')
      .set(auth())
      .send({
        title: 'Fixed with task',
        startTime: '08:00',
        endTime: '09:00',
        daysOfWeek: [currentWeekday()],
        type: 'fixed',
        tasks: [{ title: 'Task', minutes: 5 }]
      });
    expect(fixed.status).toBe(400);

    const first = await createFlexibleBlock({
      title: 'First',
      startTime: '08:00',
      endTime: '09:00',
      tasks: [{ title: 'Task', minutes: 30 }]
    });
    expect(first.type).toBe('flexible');
    const overlap = await request(app)
      .post('/api/blocks')
      .set(auth())
      .send({
        title: 'Overlap',
        startTime: '08:30',
        endTime: '09:30',
        daysOfWeek: [currentWeekday()],
        type: 'flexible',
        tasks: [{ title: 'Task', minutes: 30 }]
      });
    expect(overlap.status).toBe(400);
    expect(overlap.body.message).toContain('overlaps');

    const defaultFixed = await request(app)
      .post('/api/blocks')
      .set(auth())
      .send({
        title: 'Default fixed',
        startTime: '10:00',
        endTime: '11:00',
        daysOfWeek: [(currentWeekday() + 1) % 7]
      });
    expect(defaultFixed.status).toBe(201);
    expect(defaultFixed.body.type).toBe('fixed');
    expect(defaultFixed.body.tasks).toEqual([]);
  });
});

describe('task sessions', () => {
  it('starts, pauses, resumes, completes, and requires a reason to skip', async () => {
    const block = await createFlexibleBlock();
    const started = await startTask(block);
    expect(started.status).toBe(201);
    expect(typeof started.body.serverNow).toBe('string');
    expect(started.body.status).toBe('active');

    const paused = await request(app)
      .post(`/api/sessions/${started.body._id}/pause`)
      .set(auth());
    expect(paused.status).toBe(200);
    expect(paused.body.status).toBe('paused');

    const resumed = await request(app)
      .post(`/api/sessions/${started.body._id}/resume`)
      .set(auth());
    expect(resumed.status).toBe(200);
    expect(resumed.body.status).toBe('active');

    const completed = await request(app)
      .post(`/api/sessions/${started.body._id}/complete`)
      .set(auth());
    expect(completed.status).toBe(200);
    expect(completed.body.status).toBe('done');
    expect((await startTask(block)).status).toBe(409);

    const second = await startTask(block, 1);
    const noReason = await request(app)
      .post(`/api/sessions/${second.body._id}/skip`)
      .set(auth())
      .send({});
    expect(noReason.status).toBe(400);
    const skipped = await request(app)
      .post(`/api/sessions/${second.body._id}/skip`)
      .set(auth())
      .send({ reason: '  Not today  ' });
    expect(skipped.status).toBe(200);
    expect(skipped.body.status).toBe('skipped');
    expect(skipped.body.skipReason).toBe('Not today');
    expect((await startTask(block, 1)).status).toBe(409);
  });

  it('pauses the previous session when switching and allows only one active under concurrency', async () => {
    const block = await createFlexibleBlock();
    const first = await startTask(block, 0);
    expect(first.status).toBe(201);
    const second = await startTask(block, 1);
    expect(second.status).toBe(201);
    expect((await TaskSession.findById(first.body._id)).status).toBe('paused');

    await TaskSession.updateOne(
      { _id: second.body._id },
      { $set: { status: 'paused', lastResumedAt: null } }
    );
    const results = await Promise.all([
      startTask(block, 0),
      startTask(block, 1)
    ]);
    expect(results.some((result) => [200, 201].includes(result.status))).toBe(true);
    expect(await TaskSession.countDocuments({ user: user._id, status: 'active' })).toBe(1);
  });

  it('uses server elapsed time, snapshots task fields, and lazily caps completion', async () => {
    const block = await createFlexibleBlock({
      tasks: [{ title: 'Snapshot title', minutes: 5 }]
    });
    const started = await startTask(block, 0);
    const resumedAt = new Date(Date.now() - 12_500);
    await TaskSession.updateOne(
      { _id: started.body._id },
      { $set: { lastResumedAt: resumedAt, spentSeconds: 10 } }
    );
    const paused = await request(app)
      .post(`/api/sessions/${started.body._id}/pause`)
      .set(auth())
      .send({ lastResumedAt: new Date(0), spentSeconds: 0 });
    expect(paused.status).toBe(200);
    expect(paused.body.spentSeconds).toBeGreaterThanOrEqual(21);
    expect(paused.body.spentSeconds).toBeLessThanOrEqual(23);

    const updated = await request(app)
      .put(`/api/blocks/${block._id}`)
      .set(auth())
      .send({
        tasks: [{ title: 'Edited title', minutes: 10 }],
        endTime: '10:00'
      });
    expect(updated.status).toBe(200);
    const snapshot = await TaskSession.findById(started.body._id);
    expect(snapshot.taskTitle).toBe('Snapshot title');
    expect(snapshot.plannedMinutes).toBe(5);

    const again = await startTask(updated.body, 0);
    const oldResume = new Date(Date.now() - 12 * 60 * 1000);
    await TaskSession.updateOne(
      { _id: again.body._id },
      { $set: { lastResumedAt: oldResume, spentSeconds: 0 } }
    );
    const listed = await request(app).get('/api/sessions')
      .set(auth())
      .query({ from: currentDate(), to: currentDate() });
    expect(listed.headers['x-server-now']).toBeTruthy();
    expect(typeof listed.body[0].serverNow).toBe('string');
    const autoDone = listed.body.find((session) => session._id === again.body._id);
    expect(autoDone.status).toBe('done');
    expect(autoDone.spentSeconds).toBe(600);
    expect(new Date(autoDone.endedAt).getTime()).toBe(oldResume.getTime() + 600_000);
  });

  it('returns saved spent seconds with serverNow for active countdowns', async () => {
    const block = await createFlexibleBlock();
    const started = await startTask(block);
    const resumedAt = new Date(Date.now() - 15_000);
    await TaskSession.updateOne(
      { _id: started.body._id },
      { $set: { spentSeconds: 30, lastResumedAt: resumedAt } }
    );
    const listed = await request(app).get('/api/sessions')
      .set(auth())
      .query({ from: currentDate(), to: currentDate() });
    const active = listed.body.find((session) => session._id === started.body._id);
    expect(active.spentSeconds).toBe(30);
    expect(new Date(active.lastResumedAt).getTime()).toBe(resumedAt.getTime());
    expect(typeof active.serverNow).toBe('string');
  });

  it('returns 404 for another user\'s block or session and marks a block done after every task', async () => {
    const block = await createFlexibleBlock();
    const wrongOwner = await startTask(block, 0, currentDate(), otherToken);
    expect(wrongOwner.status).toBe(404);

    const first = await startTask(block, 0);
    const crossUser = await request(app)
      .post(`/api/sessions/${first.body._id}/pause`)
      .set(auth(otherToken));
    expect(crossUser.status).toBe(404);

    await request(app).post(`/api/sessions/${first.body._id}/complete`).set(auth());
    const second = await startTask(block, 1);
    await request(app).post(`/api/sessions/${second.body._id}/complete`).set(auth());
    const log = await BlockLog.findOne({ user: user._id, block: block._id });
    expect(log.status).toBe('done');
  });

  it('rejects starting on a weekday when the block is not scheduled', async () => {
    const otherDay = (currentWeekday() + 1) % 7;
    const block = await createFlexibleBlock({ weekday: otherDay });
    const response = await startTask(block, 0, currentDate());
    expect(response.status).toBe(400);
    expect(response.body.message).toContain('does not run');
  });
});

describe('stats', () => {
  it('reports fractional flexible progress and preserves fixed-only counts', async () => {
    const day = currentDate();
    const block = await createFlexibleBlock({
      tasks: [
        { title: 'Fit', minutes: 30, category: 'Fitness' },
        { title: 'Study', minutes: 30, category: 'Study' }
      ]
    });
    const session = await startTask(block, 0, day);
    await request(app).post(`/api/sessions/${session.body._id}/complete`).set(auth());
    const flexibleStats = await request(app).get('/api/stats')
      .set(auth()).query({ from: day, to: day });
    expect(flexibleStats.status).toBe(200);
    expect(flexibleStats.body.daily[0].progress).toBe(0.5);
    expect(flexibleStats.body.daily[0].percent).toBe(50);
    expect(flexibleStats.body.daily[0].done).toBe(0);
    expect(flexibleStats.body.byCategory.find((entry) => entry.category === 'Fitness').done)
      .toBe(1);

    await Promise.all([
      BlockLog.deleteMany({}),
      TaskSession.deleteMany({}),
      TimeBlock.deleteMany({})
    ]);
    const fixed = await TimeBlock.create([
      {
        user: user._id,
        title: 'Fixed done',
        startTime: '08:00',
        endTime: '09:00',
        category: 'Study',
        daysOfWeek: [new Date(`${day}T00:00:00Z`).getUTCDay()]
      },
      {
        user: user._id,
        title: 'Fixed skipped',
        startTime: '09:00',
        endTime: '10:00',
        category: 'Fitness',
        daysOfWeek: [new Date(`${day}T00:00:00Z`).getUTCDay()]
      }
    ]);
    await BlockLog.create([
      { user: user._id, date: day, block: fixed[0]._id, status: 'done' },
      { user: user._id, date: day, block: fixed[1]._id, status: 'skipped' }
    ]);
    const fixedStats = await request(app).get('/api/stats')
      .set(auth()).query({ from: day, to: day });
    expect(fixedStats.body.daily[0]).toMatchObject({
      scheduled: 2,
      done: 1,
      skipped: 1,
      missed: 0,
      percent: 50,
      progress: 1
    });
  });
});

describe('templates and migration', () => {
  it('appends without duplicates and replaces only blocks, preserving logs and sessions', async () => {
    const listed = await request(app).get('/api/templates').set(auth());
    expect(listed.status).toBe(200);
    expect(listed.body.map(({ id }) => id)).toEqual(['blank', 'student']);

    const duplicate = await TimeBlock.create({
      user: user._id,
      title: 'Bath, breakfast and mobility training',
      startTime: '06:00',
      endTime: '07:45',
      category: 'Routine',
      daysOfWeek: [1, 2, 3, 4, 5, 6]
    });
    const appended = await request(app).post('/api/templates/apply')
      .set(auth())
      .send({ template: 'student', mode: 'append' });
    expect(appended.status).toBe(200);
    expect(appended.body.skipped).toBe(1);
    expect(await TimeBlock.countDocuments({ user: user._id })).toBe(10);

    const flexBlock = await TimeBlock.findOne({ user: user._id, type: 'flexible' });
    const session = await TaskSession.create({
      user: user._id,
      date: currentDate(),
      block: flexBlock._id,
      taskId: flexBlock.tasks[0]._id,
      taskTitle: flexBlock.tasks[0].title,
      plannedMinutes: flexBlock.tasks[0].minutes,
      category: flexBlock.tasks[0].category,
      status: 'paused'
    });
    await BlockLog.create({
      user: user._id,
      date: currentDate(),
      block: duplicate._id,
      status: 'done'
    });
    const notConfirmed = await request(app).post('/api/templates/apply')
      .set(auth())
      .send({ template: 'blank', mode: 'replace' });
    expect(notConfirmed.status).toBe(400);

    const replaced = await request(app).post('/api/templates/apply')
      .set(auth())
      .send({ template: 'blank', mode: 'replace', confirm: true });
    expect(replaced.status).toBe(200);
    expect(replaced.body.removed).toHaveLength(10);
    expect(await BlockLog.countDocuments({ user: user._id })).toBe(1);
    expect(await TaskSession.exists({ _id: session._id })).toBeTruthy();
  });

  it('rejects template append when a non-duplicate block overlaps', async () => {
    await TimeBlock.create({
      user: user._id,
      title: 'Existing overlap',
      startTime: '06:30',
      endTime: '07:00',
      category: 'Routine',
      daysOfWeek: [1]
    });
    const response = await request(app).post('/api/templates/apply')
      .set(auth())
      .send({ template: 'student', mode: 'append' });
    expect(response.status).toBe(400);
    expect(response.body.message).toContain('overlaps');
    expect(await TimeBlock.countDocuments({ user: user._id })).toBe(1);
  });

  it('migrates only missing fields, is idempotent, and leaves dry-run unchanged', async () => {
    await TimeBlock.collection.insertOne({
      user: user._id,
      title: 'Legacy',
      startTime: '08:00',
      endTime: '09:00',
      daysOfWeek: [currentWeekday()]
    });
    expect(await migrateFlexibleBlocks({ dryRun: true })).toBe(1);
    let legacy = await TimeBlock.collection.findOne({ title: 'Legacy' });
    expect(legacy.type).toBeUndefined();
    expect(legacy.tasks).toBeUndefined();
    expect(await migrateFlexibleBlocks()).toBe(1);
    expect(await migrateFlexibleBlocks()).toBe(0);
    legacy = await TimeBlock.collection.findOne({ title: 'Legacy' });
    expect(legacy.type).toBe('fixed');
    expect(legacy.tasks).toEqual([]);
  });
});

describe('registration', () => {
  it('does not seed a timetable and keeps the existing response shape', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'New User',
      email: 'new-user@example.test',
      password: 'password123'
    });
    expect(response.status).toBe(201);
    expect(Object.keys(response.body).sort()).toEqual(['token', 'user']);
    expect(response.body.user.timeFormat).toBe('12h');
    expect(await TimeBlock.countDocuments({ user: response.body.user._id })).toBe(0);
  });
});

describe('Pomodoro persistence', () => {
  it('upserts idempotently and keeps session counts scoped to the user', async () => {
    const endedAt = new Date(Date.now() - 10_000);
    const payload = {
      cycleId: 'focus-cycle-1',
      startedAt: new Date(endedAt.getTime() - 25 * 60_000).toISOString(),
      endedAt: endedAt.toISOString(),
      minutes: 25
    };
    const first = await request(app).post('/api/pomodoro').set(auth()).send(payload);
    const repeated = await request(app).post('/api/pomodoro').set(auth()).send(payload);
    expect(first.status).toBe(200);
    expect(repeated.status).toBe(200);
    expect(await PomodoroSession.countDocuments({ user: user._id })).toBe(1);

    const otherOwner = await request(app).post('/api/pomodoro')
      .set(auth(otherToken))
      .send({ ...payload, cycleId: 'other-user-cycle' });
    expect(otherOwner.status).toBe(200);
    const counts = await request(app).get('/api/pomodoro')
      .set(auth())
      .query({ from: first.body.session.date, to: first.body.session.date });
    expect(counts.body.counts).toEqual([{ date: first.body.session.date, count: 1 }]);
  });

  it('rejects future end times and assigns the completion date in the user timezone', async () => {
    const future = await request(app).post('/api/pomodoro')
      .set(auth())
      .send({
        cycleId: 'future-cycle',
        startedAt: new Date().toISOString(),
        endedAt: new Date(Date.now() + 120_000).toISOString(),
        minutes: 25
      });
    expect(future.status).toBe(400);

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-08T18:30:05.000Z'));
    const midnightIst = await request(app).post('/api/pomodoro')
      .set(auth())
      .send({
        cycleId: 'ist-midnight',
        startedAt: '2026-12-08T18:04:59.000Z',
        endedAt: '2026-12-08T18:29:59.000Z',
        minutes: 25
      });
    expect(midnightIst.status).toBe(200);
    expect(midnightIst.body.session.date).toBe('2026-12-08');
  });
});
