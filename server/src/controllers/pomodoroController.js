import { DateTime } from 'luxon';
import { validationResult } from 'express-validator';
import { PomodoroSession } from '../models/index.js';
import { dateRange, todayIn } from '../utils/dates.js';

function validationMessage(req) {
  const errors = validationResult(req);
  return errors.isEmpty() ? null : errors.array()[0].msg;
}

export async function createPomodoroSession(req, res, next) {
  const message = validationMessage(req);
  if (message) {
    return res.status(400).json({ message });
  }

  const startedAt = new Date(req.body.startedAt);
  const endedAt = new Date(req.body.endedAt);
  const now = new Date();
  if (startedAt > endedAt) {
    return res.status(400).json({ message: 'startedAt must not be after endedAt' });
  }
  if (endedAt.getTime() > now.getTime() + 60_000) {
    return res.status(400).json({ message: 'endedAt must not be in the future' });
  }

  try {
    const date = DateTime.fromJSDate(endedAt)
      .setZone(req.user.timezone)
      .toISODate();
    const session = await PomodoroSession.findOneAndUpdate(
      { user: req.user._id, cycleId: req.body.cycleId },
      {
        $setOnInsert: {
          user: req.user._id,
          cycleId: req.body.cycleId,
          startedAt,
          endedAt,
          minutes: Number(req.body.minutes),
          date
        }
      },
      { upsert: true, new: true, runValidators: true }
    );
    return res.status(200).json({ session, serverNow: now.toISOString() });
  } catch (error) {
    if (error?.code === 11000) {
      try {
        const session = await PomodoroSession.findOne({
          user: req.user._id,
          cycleId: req.body.cycleId
        });
        if (session) {
          return res.status(200).json({ session, serverNow: new Date().toISOString() });
        }
      } catch (lookupError) {
        return next(lookupError);
      }
    }
    return next(error);
  }
}

export async function getPomodoroCounts(req, res, next) {
  try {
    const today = todayIn(req.user.timezone);
    let dates;
    try {
      dates = dateRange(
        req.query.from || req.query.to || today,
        req.query.to || req.query.from || today
      );
    } catch (error) {
      return res.status(error.status || 400).json({ message: error.message });
    }
    const counts = await PomodoroSession.aggregate([
      {
        $match: {
          user: req.user._id,
          date: { $gte: dates[0], $lte: dates[dates.length - 1] }
        }
      },
      { $group: { _id: '$date', count: { $sum: 1 } } }
    ]);
    const byDate = new Map(counts.map((entry) => [entry._id, entry.count]));
    return res.status(200).json({
      counts: dates.map((date) => ({ date, count: byDate.get(date) || 0 })),
      serverNow: new Date().toISOString()
    });
  } catch (error) {
    return next(error);
  }
}
