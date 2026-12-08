// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  computeDueNotifications,
  deliverNotificationBatch,
  formatNotificationBatch,
  formatMissedNotification,
  showNotificationBatch,
  splitDueNotifications,
  withNotificationDispatchLock
} from '../src/utils/notifications.js';
import {
  cleanupStorage,
  FIRED_NOTIFICATIONS_KEY,
  readFiredNotifications,
  saveFiredNotifications
} from '../src/utils/notificationStorage.js';
import { nowInUserTz } from '../src/utils/time.js';

const timezone = 'Asia/Kolkata';
const block = {
  _id: 'block-1',
  title: 'Study',
  type: 'fixed',
  startTime: '10:00',
  endTime: '11:00',
  daysOfWeek: [2]
};

function nowAt(localTime, zone = timezone, date = '2026-03-10') {
  const [hours, minutes] = localTime.split(':').map(Number);
  const instant = new Date(Date.UTC(2026, 2, 10, hours, minutes) - (zone === timezone ? 5.5 : 0) * 60 * 60 * 1000);
  return nowInUserTz(zone, instant);
}

function fireInto(fired, notifications, timestamp = 1) {
  for (const notification of notifications) {
    fired[notification.date] ||= {};
    fired[notification.date][notification.key] = timestamp;
  }
}

class MemoryStorage {
  values = new Map();
  failWrites = false;

  get length() {
    return this.values.size;
  }

  key(index) {
    return [...this.values.keys()][index] || null;
  }

  getItem(key) {
    return this.values.get(key) ?? null;
  }

  setItem(key, value) {
    if (this.failWrites) throw new Error('QuotaExceededError');
    this.values.set(key, String(value));
  }

  removeItem(key) {
    this.values.delete(key);
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('block notification scheduling', () => {
  it('fires the five-minute, start, and pending end reminders once', () => {
    const fired = {};
    const beforeStart = computeDueNotifications({
      blocks: [block],
      nowInUserTz: nowAt('09:55'),
      fired
    });
    expect(beforeStart.map(({ type }) => type)).toEqual(['start-5']);
    fireInto(fired, beforeStart);

    const atStart = computeDueNotifications({
      blocks: [block],
      nowInUserTz: nowAt('10:00'),
      fired
    });
    expect(atStart.map(({ type }) => type)).toEqual(['start']);
    fireInto(fired, atStart);

    const beforeEnd = computeDueNotifications({
      blocks: [block],
      nowInUserTz: nowAt('10:55'),
      fired
    });
    expect(beforeEnd.map(({ type }) => type)).toEqual(['end-5']);
    fireInto(fired, beforeEnd);
    expect(computeDueNotifications({
      blocks: [block],
      nowInUserTz: nowAt('10:55'),
      fired
    })).toEqual([]);
  });

  it('re-arms an edited block time and ignores deleted blocks', () => {
    const fired = {};
    const first = computeDueNotifications({
      blocks: [block],
      nowInUserTz: nowAt('10:00')
    });
    fireInto(fired, first);
    const edited = { ...block, startTime: '10:30' };
    expect(computeDueNotifications({
      blocks: [edited],
      nowInUserTz: nowAt('10:25'),
      fired
    }).map(({ type }) => type)).toContain('start-5');
    expect(computeDueNotifications({
      blocks: [],
      nowInUserTz: nowAt('10:25'),
      fired
    })).toEqual([]);
  });

  it('does not repeat an event after a timezone change on the same calendar date', () => {
    const earlyBlock = { ...block, startTime: '05:00', endTime: '20:00' };
    const first = computeDueNotifications({
      blocks: [earlyBlock],
      nowInUserTz: nowInUserTz('Asia/Kolkata', new Date('2026-03-10T12:00:00Z'))
    });
    const fired = {};
    fireInto(fired, first);
    expect(computeDueNotifications({
      blocks: [earlyBlock],
      nowInUserTz: nowInUserTz('America/New_York', new Date('2026-03-10T12:00:00Z')),
      fired
    }).some(({ type }) => type === 'start')).toBe(false);
  });

  it('splits recent catch-up events from old events and groups simultaneous reminders', () => {
    const now = Date.now();
    const notifications = [
      { dueAt: now - 60_000, message: 'A', blockId: 'a', type: 'start' },
      { dueAt: now - 60_000, message: 'B', blockId: 'b', type: 'end-5' },
      { dueAt: now - 30 * 60_000, message: 'C', blockId: 'c', type: 'start' }
    ];
    const split = splitDueNotifications(notifications, now);
    expect(split.recent).toHaveLength(2);
    expect(split.missed).toHaveLength(1);
    expect(formatMissedNotification(split.missed)).toBe('While you were away: C');
    expect(formatNotificationBatch(split.recent)).toMatchObject({
      message: 'A\nB',
      tag: 'chronos:a:start|b:end-5'
    });
  });

  it('only emits the end reminder while the block log is pending', () => {
    const done = computeDueNotifications({
      blocks: [block],
      sessions: { logs: [{ block: 'block-1', date: '2026-03-10', status: 'done' }] },
      nowInUserTz: nowAt('10:55')
    });
    expect(done.some(({ type }) => type === 'end-5')).toBe(false);
  });

  it('asks for a first task at flexible-block start and supports another task ending later', () => {
    const flexible = {
      ...block,
      type: 'flexible',
      startTime: '18:00',
      endTime: '23:00',
      tasks: [{ _id: 'task-1' }, { _id: 'task-2' }, { _id: 'task-3' }]
    };
    const atStart = computeDueNotifications({
      blocks: [flexible],
      nowInUserTz: nowAt('18:00')
    });
    expect(atStart.map(({ type }) => type)).toContain('pick-first');

    const firstEnd = nowAt('18:30');
    const completedFirst = [{
      date: '2026-03-10',
      block: 'block-1',
      taskId: 'task-1',
      status: 'done',
      endedAt: firstEnd.toISOString()
    }];
    const firstNext = computeDueNotifications({
      blocks: [flexible],
      sessions: { taskSessions: completedFirst },
      nowInUserTz: firstEnd
    });
    const nextTask = firstNext.find(({ type }) => type === 'pick-next');
    expect(nextTask).toBeDefined();
    const fired = {};
    fireInto(fired, [nextTask], firstEnd.valueOf());

    const secondEnd = nowAt('19:00');
    const secondNext = computeDueNotifications({
      blocks: [flexible],
      sessions: {
        taskSessions: [
          ...completedFirst,
          {
            date: '2026-03-10',
            block: 'block-1',
            taskId: 'task-2',
            status: 'skipped',
            endedAt: secondEnd.toISOString()
          }
        ]
      },
      nowInUserTz: secondEnd,
      fired
    });
    expect(secondNext.some(({ type }) => type === 'pick-next')).toBe(true);
  });
});

describe('notification display and cross-tab claiming', () => {
  it.each(['denied', 'unsupported'])(
    'uses the in-app path only when permission is %s',
    async (permission) => {
      const NotificationMock = vi.fn();
      const showNotification = vi.fn();
      const onInApp = vi.fn();
      await expect(deliverNotificationBatch({
        notifications: [{ message: 'test', blockId: 'b', type: 'start' }],
        permission,
        onInApp,
        windowRef: { Notification: NotificationMock },
        navigatorRef: { serviceWorker: { getRegistration: vi.fn().mockResolvedValue({ showNotification }) } }
      })).resolves.toBe('test');
      expect(showNotification).not.toHaveBeenCalled();
      expect(NotificationMock).not.toHaveBeenCalled();
      expect(onInApp).toHaveBeenCalledWith('test');
    }
  );

  it('prefers the service worker for granted notifications', async () => {
    const showNotification = vi.fn().mockResolvedValue(undefined);
    const NotificationMock = vi.fn();
    await showNotificationBatch({
      notifications: [{ message: 'test', blockId: 'b', type: 'start' }],
      permission: 'granted',
      windowRef: { Notification: NotificationMock },
      navigatorRef: {
        serviceWorker: {
          getRegistration: vi.fn().mockResolvedValue({ showNotification })
        }
      }
    });
    expect(showNotification).toHaveBeenCalledWith(
      'Chronos',
      expect.objectContaining({ body: 'test', tag: 'chronos:b:start' })
    );
    expect(NotificationMock).not.toHaveBeenCalled();
  });

  it('claims a simultaneous notification batch only once across tabs', async () => {
    let locked = false;
    vi.stubGlobal('navigator', {
      locks: {
        request: async (_name, _options, callback) => {
          if (locked) return callback(null);
          locked = true;
          try {
            return await callback({});
          } finally {
            locked = false;
          }
        }
      }
    });
    const callback = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      return true;
    });
    await Promise.all([
      withNotificationDispatchLock(callback),
      withNotificationDispatchLock(callback)
    ]);
    expect(callback).toHaveBeenCalledTimes(1);
  });
});

describe('notification history cleanup', () => {
  it('keeps only today and yesterday and caps history at 200 entries', () => {
    const storage = new MemoryStorage();
    const events = {};
    for (let index = 0; index < 205; index += 1) {
      events[`key-${index}`] = index;
    }
    storage.setItem(FIRED_NOTIFICATIONS_KEY, JSON.stringify({
      '2026-03-10': events,
      '2026-03-09': { yesterday: 1000 },
      '2026-03-08': { old: 1 }
    }));
    storage.setItem('notified:2026-03-10', JSON.stringify(['legacy']));
    cleanupStorage({ storage, today: '2026-03-10', now: Date.UTC(2026, 2, 10) });
    const saved = readFiredNotifications({ storage });
    expect(Object.keys(saved).sort()).toEqual(['2026-03-09', '2026-03-10']);
    expect(Object.values(saved).reduce((sum, day) => sum + Object.keys(day).length, 0)).toBe(200);
    expect(storage.getItem('notified:2026-03-10')).toBeNull();
  });

  it('resets corrupt history and removes old Chronos keys without deleting active timers', () => {
    const storage = new MemoryStorage();
    storage.setItem(FIRED_NOTIFICATIONS_KEY, '{broken');
    storage.setItem('chronos:pomodoro:2026-03-01', 'old');
    storage.setItem('chronos:pomodoro:completed:user:cycle', JSON.stringify({
      status: 'done',
      endedAt: '2026-03-01T00:00:00.000Z'
    }));
    storage.setItem('chronos:pomodoro:active-user', JSON.stringify({
      status: 'running',
      startedAt: '2026-03-09T00:00:00.000Z'
    }));
    cleanupStorage({ storage, today: '2026-03-10', now: Date.UTC(2026, 2, 10) });
    expect(readFiredNotifications({ storage })).toEqual({});
    expect(storage.getItem('chronos:pomodoro:2026-03-01')).toBeNull();
    expect(storage.getItem('chronos:pomodoro:completed:user:cycle')).toBeNull();
    expect(storage.getItem('chronos:pomodoro:active-user')).not.toBeNull();
  });

  it('handles quota errors without throwing', () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    expect(() => saveFiredNotifications(
      { '2026-03-10': { event: 1 } },
      { storage, today: '2026-03-10' }
    )).not.toThrow();
    expect(readFiredNotifications({ storage })).toEqual({});
  });
});
