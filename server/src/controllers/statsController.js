import { BlockLog, Goal, TimeBlock, Todo } from '../models/index.js';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function formatLocalDate(date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseLocalDate(value) {
  if (typeof value !== 'string' || !datePattern.test(value)) {
    return null;
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(0, 0, 0, 0);

  if (
    date.getFullYear() !== year
    || date.getMonth() !== month - 1
    || date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function shiftDate(date, offset) {
  const shifted = new Date(date.getTime());
  shifted.setDate(shifted.getDate() + offset);
  return shifted;
}

function enumerateDates(fromDate, toDate) {
  const dates = [];
  for (let date = new Date(fromDate.getTime()); date <= toDate; date = shiftDate(date, 1)) {
    dates.push(formatLocalDate(date));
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
    const key = `${group._id.date}|${String(group._id.block)}`;
    logs.set(key, group._id.status);
  }
  return logs;
}

function getDailyMetrics(dates, blocks, logs, today) {
  return dates.map((date) => {
    const weekday = parseLocalDate(date).getDay();
    const scheduledBlocks = blocks.filter((block) => block.daysOfWeek?.includes(weekday));
    let done = 0;
    let skipped = 0;
    let missed = 0;

    for (const block of scheduledBlocks) {
      const status = logs.get(`${date}|${String(block._id)}`);
      if (status === 'done') {
        done += 1;
      } else if (status === 'skipped') {
        skipped += 1;
      } else if (date < today && (!status || status === 'pending')) {
        missed += 1;
      }
    }

    const scheduled = scheduledBlocks.length;
    const percent = scheduled === 0 ? 0 : Math.round((done / scheduled) * 100);
    return { date, scheduled, done, skipped, missed, percent };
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

export async function getStats(req, res, next) {
  try {
    const todayDate = new Date();
    todayDate.setHours(0, 0, 0, 0);
    const today = formatLocalDate(todayDate);
    const toDate = req.query.to ? parseLocalDate(req.query.to) : todayDate;
    const fromDate = req.query.from
      ? parseLocalDate(req.query.from)
      : toDate && shiftDate(toDate, -6);

    if (!fromDate || !toDate) {
      return res.status(400).json({ message: 'from and to must be valid YYYY-MM-DD dates' });
    }
    if (fromDate > toDate) {
      return res.status(400).json({ message: 'from must be on or before to' });
    }

    const from = formatLocalDate(fromDate);
    const to = formatLocalDate(toDate);
    const streakFrom = formatLocalDate(shiftDate(todayDate, -89));
    const streakDates = enumerateDates(parseLocalDate(streakFrom), todayDate);
    const userId = req.user._id;

    const [
      blocks,
      rangeLogGroups,
      streakLogGroups,
      completedTodoCount,
      achievedGoalCount
    ] = await Promise.all([
      TimeBlock.aggregate([
        { $match: { user: userId } },
        { $project: { _id: 1, category: 1, daysOfWeek: 1 } }
      ]),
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

    const daily = getDailyMetrics(
      enumerateDates(fromDate, toDate),
      blocks,
      indexLogs(rangeLogGroups),
      today
    );
    const streakDaily = getDailyMetrics(
      streakDates,
      blocks,
      indexLogs(streakLogGroups),
      today
    );
    const rangeLogs = indexLogs(rangeLogGroups);
    const categories = new Map();

    for (const block of blocks) {
      const category = block.category || 'Uncategorized';
      if (!categories.has(category)) {
        categories.set(category, { category, scheduled: 0, done: 0 });
      }
    }

    for (const date of enumerateDates(fromDate, toDate)) {
      const weekday = parseLocalDate(date).getDay();
      for (const block of blocks) {
        if (!block.daysOfWeek?.includes(weekday)) {
          continue;
        }
        const category = block.category || 'Uncategorized';
        const categoryStats = categories.get(category);
        categoryStats.scheduled += 1;
        if (rangeLogs.get(`${date}|${String(block._id)}`) === 'done') {
          categoryStats.done += 1;
        }
      }
    }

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
