import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app.js';
import {
  BlockLog,
  NotificationLog,
  PushSubscription,
  TaskSession,
  TimeBlock,
  User
} from '../src/models/index.js';
import { runPushScheduler } from '../src/services/pushScheduler.js';
import { weekdayOf } from '../src/utils/dates.js';

let mongo;
let user;
let otherUser;
let token;
let otherToken;

function auth(value = token) {
  return { Authorization: `Bearer ${value}` };
}

async function createUser(name, timezone = 'Asia/Kolkata') {
  return User.create({
    name,
    email: `${name.toLowerCase()}@push.test`,
    password: 'hashed-password',
    timezone
  });
}

async function createSubscription(owner = user, endpointSuffix = 'one') {
  return PushSubscription.create({
    user: owner._id,
    endpoint: `https://push.example.test/subscription/${endpointSuffix}`,
    keys: { p256dh: 'publicKey123', auth: 'authKey123' },
    userAgent: 'Vitest'
  });
}

async function createScheduledBlock(owner, {
  date = '2026-12-08',
  startTime = '20:00',
  endTime = '21:00',
  type = 'fixed',
  tasks = []
} = {}) {
  return TimeBlock.create({
    user: owner._id,
    title: 'Evening study',
    startTime,
    endTime,
    category: 'Study',
    daysOfWeek: [weekdayOf(date)],
    type,
    tasks
  });
}

beforeAll(async () => {
  process.env.JWT_SECRET = 'push-test-secret';
  process.env.VAPID_PUBLIC_KEY = 'test-public-key';
  process.env.VAPID_PRIVATE_KEY = 'test-private-key';
  process.env.VAPID_SUBJECT = 'mailto:admin@example.test';
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all([
    User.syncIndexes(),
    TimeBlock.syncIndexes(),
    BlockLog.syncIndexes(),
    TaskSession.syncIndexes(),
    PushSubscription.syncIndexes(),
    NotificationLog.syncIndexes()
  ]);
}, 300_000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([
    BlockLog.deleteMany({}),
    NotificationLog.deleteMany({}),
    PushSubscription.deleteMany({}),
    TaskSession.deleteMany({}),
    TimeBlock.deleteMany({}),
    User.deleteMany({})
  ]);
  user = await createUser('First');
  otherUser = await createUser('Second', 'UTC');
  token = jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET);
  otherToken = jwt.sign({ sub: otherUser._id.toString() }, process.env.JWT_SECRET);
});

describe('push subscription endpoints', () => {
  it('requires authentication and validates subscriptions', async () => {
    expect((await request(app).get('/api/push/public-key')).status).toBe(401);
    expect((await request(app).post('/api/push/subscribe').send({})).status).toBe(401);
    expect((await request(app).delete('/api/push/unsubscribe').send({})).status).toBe(401);

    const invalid = await request(app)
      .post('/api/push/subscribe')
      .set(auth())
      .send({ endpoint: 'http://invalid', keys: { p256dh: '', auth: '' } });
    expect(invalid.status).toBe(400);

    const keyResponse = await request(app)
      .get('/api/push/public-key')
      .set(auth());
    expect(keyResponse.status).toBe(200);
    expect(keyResponse.body).toEqual({ publicKey: 'test-public-key' });
  });

  it('scopes subscribe and unsubscribe to the authenticated user', async () => {
    const body = {
      endpoint: 'https://push.example.test/subscription/scoped',
      keys: { p256dh: 'publicKey123', auth: 'authKey123' }
    };
    const subscribed = await request(app)
      .post('/api/push/subscribe')
      .set(auth())
      .send(body);
    expect(subscribed.status).toBe(201);
    expect(await PushSubscription.exists({ user: user._id, endpoint: body.endpoint })).toBeTruthy();

    const otherSubscribe = await request(app)
      .post('/api/push/subscribe')
      .set(auth(otherToken))
      .send(body);
    expect(otherSubscribe.status).toBe(409);

    const otherUnsubscribe = await request(app)
      .delete('/api/push/unsubscribe')
      .set(auth(otherToken))
      .send({ endpoint: body.endpoint });
    expect(otherUnsubscribe.status).toBe(204);
    expect(await PushSubscription.exists({ user: user._id, endpoint: body.endpoint })).toBeTruthy();

    const unsubscribed = await request(app)
      .delete('/api/push/unsubscribe')
      .set(auth())
      .send({ endpoint: body.endpoint });
    expect(unsubscribed.status).toBe(204);
    expect(await PushSubscription.exists({ endpoint: body.endpoint })).toBeFalsy();
  });
});

describe('server push scheduler', () => {
  it('sends each due event once across repeated scheduler runs', async () => {
    const now = new Date('2026-12-08T14:25:00.000Z');
    const block = await createScheduledBlock(user);
    await createSubscription();
    const sender = vi.fn().mockResolvedValue({});

    await runPushScheduler({ now, sender });
    await runPushScheduler({ now, sender });

    expect(sender).toHaveBeenCalledTimes(1);
    const [subscription, payload, options] = sender.mock.calls[0];
    expect(subscription.endpoint).toContain('subscription/one');
    expect(JSON.parse(payload)).toMatchObject({
      body: 'Starting in 5 minutes: Evening study',
      tag: `chronos:${block._id}:start-5`,
      url: '/'
    });
    expect(options).toEqual({ TTL: 120, urgency: 'high' });
    expect(await NotificationLog.countDocuments({ user: user._id })).toBe(1);
  });

  it('computes scheduled moments in each user timezone', async () => {
    await createScheduledBlock(user);
    await createScheduledBlock(otherUser);
    await createSubscription(user, 'kolkata');
    await createSubscription(otherUser, 'utc');
    const sender = vi.fn().mockResolvedValue({});

    await runPushScheduler({
      now: new Date('2026-12-08T14:25:00.000Z'),
      sender
    });

    expect(sender).toHaveBeenCalledTimes(1);
    expect(sender.mock.calls[0][0].endpoint).toContain('subscription/kolkata');
  });

  it('removes expired subscriptions when the push service returns 410', async () => {
    await createScheduledBlock(user);
    const subscription = await createSubscription();
    const sender = vi.fn().mockRejectedValue(Object.assign(new Error('gone'), {
      statusCode: 410
    }));

    await runPushScheduler({
      now: new Date('2026-12-08T14:25:00.000Z'),
      sender
    });

    expect(await PushSubscription.exists({ _id: subscription._id })).toBeFalsy();
  });

  it('creates the unique and seven-day TTL indexes', async () => {
    const pushIndexes = await PushSubscription.collection.indexes();
    const logIndexes = await NotificationLog.collection.indexes();
    expect(pushIndexes.some((index) => index.unique && index.key.endpoint === 1)).toBe(true);
    expect(logIndexes.some((index) => (
      index.unique && index.key.user === 1 && index.key.key === 1
    ))).toBe(true);
    expect(logIndexes.some((index) => (
      index.key.sentAt === 1 && index.expireAfterSeconds === 604800
    ))).toBe(true);
  });
});
