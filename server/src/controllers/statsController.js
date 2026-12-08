import { BlockLog, Goal, TaskSession, TimeBlock, Todo } from '../models/index.js';
import { settleTaskSession } from '../services/taskSessions.js';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function formatUtcDate(date) {
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseUtcDate(value) {
  if (typeof value !== 'string' || !datePattern.test(value)) {
    return null;
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function shiftDate(date, offset) {
  const shifted = new Date(date.getTime());
  shifted.setUTCDate(shifted.getUTCDate() + offset);
  return shifted;
}

function enumerateDates(fromDate, toDate) {
  const dates = [];
  for (let date = new Date(fromDate.getTime()); date <= toDate; date = shiftDate(date, 1)) {
    dates.push(formatUtcDate(date));
  }
  return dates;
}

function aggregateLogs(startDate, endDate, userId) {
  return BlockLog.aggregate([
    {
      $match: {
        user: userId,
        date: { $gte: startDate, $lte: endDate }
      }
    },
    {
      $group: {
        _id: { date: '$date', block: '$block', status: '$status' },
        count: { $sum: 1 }
      }
    }
  ]);
}

function indexLogs(logGroups) {
  const logs = new Map();
  for (const group of logGroups) {
    logs.set(`${group._id.date}|${String(group._id.block)}`, group._id.status);
  }
  return logs;
}

function getTaskSession(sessions, date, blockId, taskId) {
  return sessions.get(`${date}|${String(blockId)}|${String(taskId)}`);
}

function getBlockProgress(block, date, logs, sessions) {
  if (block.type !== 'flexible') {
    return logs.get(`${date}|${String(block._id)}`) === 'done' ? 1 : 0;
  }
  const totalMinutes = (block.tasks || []).reduce((total, task) => total + task.minutes, 0);
  if (!totalMinutes) {
    return 0;
  }
  const completedMinutes = (block.tasks || []).reduce((total, task) => {
    const session = getTaskSession(sessions, date, block._id, task._id);
    return total + (session?.status === 'done' ? task.minutes : 0);
  }, 0);
  return Math.min(1, completedMinutes / totalMinutes);
}

function getDailyMetrics(dates, blocks, logs, sessions, today) {
  return dates.map((date) => {
    const weekday = parseUtcDate(date).getUTCDay();
    const scheduledBlocks = blocks.filter((block) => block.daysOfWeek?.includes(weekday));
    let done = 0;
    let skipped = 0;
    let missed = 0;
    let progress = 0;
    const blockProgress = [];

    for (const block of scheduledBlocks) {
      const key = `${date}|${String(block._id)}`;
      const status = logs.get(key);
      const blockValue = getBlockProgress(block, date, logs, sessions);
      progress += blockValue;
      blockProgress.push({ block: String(block._id), progress: blockValue });
      if (blockValue >= 1) {
        done += 1;
      } else if (status === 'skipped') {
        skipped += 1;
      } else if (date < today && (!status || status === 'pending')) {
        missed += 1;
      }
    }

    const scheduled = scheduledBlocks.length;
    const percent = scheduled === 0 ? 0 : Math.round((progress / scheduled) * 100);
    return { date, scheduled, done, skipped, missed, percent, progress, blocks: blockProgress };
  });
}

function getStreak(daily) {
  let best = 0;
  let run = 0;
  for (const day of daily) {
    if (day.percent >= 70) {
      run += 1;
      best = Math.max(best, run);
    } else {
      run = 0;
    }
  }

  let current = 0;
  let index = daily.length - 1;
  if (index >= 0 && daily[index].percent < 70) {
    index -= 1;
  }
  for (; index >= 0 && daily[index].percent >= 70; index -= 1) {
    current += 1;
  }
  return { current, best };
}

function countFromAggregation(result) {
  return result[0]?.count ?? 0;
}

function ensureCategory(categories, category) {
  const key = category || 'Uncategorized';
  if (!categories.has(key)) {
    categories.set(key, { category: key, scheduled: 0, done: 0 });
  }
  return categories.get(key);
}

function addCategorySchedule(categories, blocks, dates) {
  for (const block of blocks) {
    if (block.type === 'flexible') {
      for (const task of block.tasks || []) {
        ensureCategory(categories, task.category || block.category);
      }
    } else {
      ensureCategory(categories, block.category);
    }
  }

  for (const date of dates) {
    const weekday = parseUtcDate(date).getUTCDay();
    for (const block of blocks) {
      if (!block.daysOfWeek?.includes(weekday)) continue;
      if (block.type === 'flexible') {
        for (const task of block.tasks || []) {
          ensureCategory(categories, task.category || block.category).scheduled += 1;
        }
      } else {
        ensureCategory(categories, block.category).scheduled += 1;
      }
    }
  }
}

function addCategoryCompletions(categories, blocks, dates, logs, sessions) {
  for (const date of dates) {
    const weekday = parseUtcDate(date).getUTCDay();
    for (const block of blocks) {
      if (!block.daysOfWeek?.includes(weekday)) continue;
      if (block.type !== 'flexible') {
        if (logs.get(`${date}|${String(block._id)}`) === 'done') {
          ensureCategory(categories, block.category).done += 1;
        }
        continue;
      }
      for (const task of block.tasks || []) {
        const session = getTaskSession(sessions, date, block._id, task._id);
        if (session?.status === 'done') {
          ensureCategory(categories, session.category || task.category || block.category).done += 1;
        }
      }
    }
  }
}

export async function getStats(req, res, next) {
  try {
    const todayDate = new Date();
    todayDate.setUTCHours(0, 0, 0, 0);
    const today = formatUtcDate(todayDate);
    const toDate = req.query.to ? parseUtcDate(req.query.to) : todayDate;
    const fromDate = req.query.from
      ? parseUtcDate(req.query.from)
      : toDate && shiftDate(toDate, -6);

    if (!fromDate || !toDate) {
      return res.status(400).json({ message: 'from and to must be valid YYYY-MM-DD dates' });
    }
    if (fromDate > toDate) {
      return res.status(400).json({ message: 'from must be on or before to' });
    }

    const from = formatUtcDate(fromDate);
    const to = formatUtcDate(toDate);
    const streakFrom = formatUtcDate(shiftDate(todayDate, -89));
    const streakDates = enumerateDates(parseUtcDate(streakFrom), todayDate);
    const dailyDates = enumerateDates(fromDate, toDate);
    const userId = req.user._id;
    const [
      blocks,
      rangeLogGroups,
      streakLogGroups,
      completedTodoCount,
      achievedGoalCount
    ] = await Promise.all([
      TimeBlock.find({ user: userId }).select('_id category daysOfWeek type tasks'),
      aggregateLogs(from, to, userId),
      aggregateLogs(streakFrom, today, userId),
      Todo.aggregate([
        { $match: { user: userId, done: true } },
        { $count: 'count' }
      ]),
      Goal.aggregate([
        {
          $match: {
            user: userId,
            $expr: { $gte: ['$progress', '$target'] }
          }
        },
        { $count: 'count' }
      ])
    ]);

    const allowedBlockIds = blocks.map((block) => block._id);
    const sessionFrom = from < streakFrom ? from : streakFrom;
    const sessionTo = to > today ? to : today;
    const taskSessions = await TaskSession.find({
      user: userId,
      date: { $gte: sessionFrom, $lte: sessionTo },
      block: { $in: allowedBlockIds }
    });
    const sessionIndex = new Map();
    const now = new Date();
    for (const session of taskSessions) {
      await settleTaskSession(session, now);
      sessionIndex.set(
        `${session.date}|${String(session.block)}|${String(session.taskId)}`,
        session
      );
    }

    const rangeLogs = indexLogs(rangeLogGroups);
    const streakLogs = indexLogs(streakLogGroups);
    const daily = getDailyMetrics(dailyDates, blocks, rangeLogs, sessionIndex, today);
    const streakDaily = getDailyMetrics(
      streakDates,
      blocks,
      streakLogs,
      sessionIndex,
      today
    );
    const categories = new Map();
    addCategorySchedule(categories, blocks, dailyDates);
    addCategoryCompletions(categories, blocks, dailyDates, rangeLogs, sessionIndex);

    const totals = daily.reduce((result, day) => ({
      done: result.done + day.done,
      skipped: result.skipped + day.skipped,
      missed: result.missed + day.missed
    }), { done: 0, skipped: 0, missed: 0 });

    return res.status(200).json({
      daily,
      byCategory: [...categories.values()].sort((left, right) => (
        left.category.localeCompare(right.category)
      )),
      streak: getStreak(streakDaily),
      totals: {
        ...totals,
        todosCompleted: countFromAggregation(completedTodoCount),
        goalsAchieved: countFromAggregation(achievedGoalCount)
      }
    });
  } catch (error) {
    return next(error);
  }
}
