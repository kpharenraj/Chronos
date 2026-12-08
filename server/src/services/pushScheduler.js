import { DateTime } from 'luxon';
import {
  BlockLog,
  NotificationLog,
  PushSubscription,
  TaskSession,
  TimeBlock,
  User
} from '../models/index.js';
import { addDays, todayIn, weekdayOf } from '../utils/dates.js';
import { configureWebPush, default as webPush } from './webPush.js';
import {
  buildBlockNotificationEvents,
  createNotificationEvent
} from '../../../shared/notificationRules.mjs';

const dueWindowMs = 2 * 60 * 1000;
const scheduleIntervalMs = 60 * 1000;
let schedulerRunning = false;

function getId(value) {
  return String(value?._id || value?.id || value || '');
}

function getInstant(date, time, timezone) {
  const instant = DateTime.fromISO(`${date}T${time}`, { zone: timezone });
  return instant.isValid ? instant.toMillis() : null;
}

export function computePushNotifications({
  user,
  blocks = [],
  logs = [],
  taskSessions = [],
  now = new Date()
}) {
  const timezone = user.timezone;
  const nowMs = now.getTime();
  const today = todayIn(timezone, now);
  const dates = [addDays(today, -1), today];
  const events = [];
  const blocksById = new Map(blocks.map((block) => [getId(block), block]));
  const pendingLogKeys = new Set(
    logs
      .filter((log) => log.status === 'pending')
      .map((log) => `${log.date}:${getId(log.block)}`)
  );
  const finishedByBlock = new Map();
  for (const session of taskSessions) {
    if (!['done', 'skipped'].includes(session.status)) continue;
    const key = `${session.date}:${getId(session.block)}`;
    if (!finishedByBlock.has(key)) finishedByBlock.set(key, new Set());
    finishedByBlock.get(key).add(getId(session.taskId));
  }

  for (const date of dates) {
    const weekday = weekdayOf(date);
    for (const block of blocks) {
      if (!(block.daysOfWeek || []).includes(weekday)) continue;
      const startAt = getInstant(date, block.startTime, timezone);
      const endAt = getInstant(date, block.endTime, timezone);
      if (startAt === null || endAt === null) continue;
      const log = logs.find((item) => (
        item.date === date && getId(item.block) === getId(block)
      ));
      events.push(...buildBlockNotificationEvents({
        date,
        block,
        startAt,
        endAt,
        pending: !log || pendingLogKeys.has(`${date}:${getId(block)}`)
      }));
    }
  }

  const nextTaskEvents = new Map();
  for (const session of taskSessions) {
    if (
      !['done', 'skipped'].includes(session.status)
      || !session.endedAt
      || !dates.includes(session.date)
    ) continue;
    const block = blocksById.get(getId(session.block));
    if (!block || !(block.daysOfWeek || []).includes(weekdayOf(session.date))) continue;
    const endedAt = new Date(session.endedAt).getTime();
    if (!Number.isFinite(endedAt)) continue;
    const finishedTasks = finishedByBlock.get(`${session.date}:${getId(block)}`) || new Set();
    if (!(block.tasks || []).some((task) => !finishedTasks.has(getId(task)))) continue;
    const event = createNotificationEvent({
      date: session.date,
      blockId: getId(block),
      type: 'pick-next',
      startTime: block.startTime,
      endTime: block.endTime,
      blockTitle: block.title,
      dueAt: endedAt
    });
    const previous = nextTaskEvents.get(event.key);
    if (!previous || event.dueAt > previous.dueAt) nextTaskEvents.set(event.key, event);
  }
  events.push(...nextTaskEvents.values());

  return events
    .filter((event) => (
      event.dueAt <= nowMs
      && nowMs - event.dueAt <= dueWindowMs
    ))
    .sort((left, right) => left.dueAt - right.dueAt);
}

async function claimNotification(userId, key, sentAt) {
  try {
    await NotificationLog.create({ user: userId, key, sentAt });
    return true;
  } catch (error) {
    if (error?.code === 11000) return false;
    console.error('Could not claim a scheduled push notification');
    return false;
  }
}

async function sendToSubscriptions(subscriptions, event, sender) {
  const payload = JSON.stringify({
    title: 'Chronos',
    body: event.message,
    tag: event.tag,
    url: '/'
  });
  for (const subscription of subscriptions) {
    try {
      await sender(
        { endpoint: subscription.endpoint, keys: subscription.keys },
        payload,
        { TTL: 120, urgency: 'high' }
      );
    } catch (error) {
      const status = Number(error?.statusCode || error?.status);
      if (status === 404 || status === 410) {
        await PushSubscription.deleteOne({
          _id: subscription._id,
          user: subscription.user
        });
      } else {
        console.error(`Push delivery failed with status ${Number.isFinite(status) ? status : 'unknown'}`);
      }
    }
  }
}

export async function runPushScheduler({
  now = new Date(),
  sender = webPush.sendNotification
} = {}) {
  if (schedulerRunning) return false;
  schedulerRunning = true;
  try {
    const userIds = await PushSubscription.distinct('user');
    for (const userId of userIds) {
      try {
        const [user, subscriptions] = await Promise.all([
          User.findById(userId).select('timezone'),
          PushSubscription.find({ user: userId })
        ]);
        if (!user || subscriptions.length === 0) continue;

        const today = todayIn(user.timezone, now);
        const dates = [addDays(today, -1), today];
        const [blocks, logs, taskSessions] = await Promise.all([
          TimeBlock.find({ user: userId }),
          BlockLog.find({ user: userId, date: { $in: dates } }),
          TaskSession.find({
            user: userId,
            date: { $in: dates },
            status: { $in: ['done', 'skipped'] }
          })
        ]);
        const events = computePushNotifications({
          user,
          blocks,
          logs,
          taskSessions,
          now
        });
        for (const event of events) {
          if (!await claimNotification(userId, event.key, now)) continue;
          await sendToSubscriptions(subscriptions, event, sender);
        }
      } catch {
        console.error('Could not schedule push notifications for a user');
      }
    }
    return true;
  } finally {
    schedulerRunning = false;
  }
}

export function startPushScheduler() {
  try {
    if (!configureWebPush()) {
      console.warn('Web Push is disabled because VAPID settings are incomplete');
      return null;
    }
  } catch {
    console.error('Web Push is disabled because VAPID settings are invalid');
    return null;
  }

  void runPushScheduler().catch(() => {
    console.error('Push notification scheduler run failed');
  });
  const timer = setInterval(() => {
    void runPushScheduler().catch(() => {
      console.error('Push notification scheduler run failed');
    });
  }, scheduleIntervalMs);
  timer.unref?.();
  return timer;
}
