import { BlockLog, TimeBlock } from '../models/index.js';
import { addDays, dateRange, isValidDateStr, todayIn } from '../utils/dates.js';

function isAllowedUserDate(date, timezone) {
  return isValidDateStr(date) && date <= addDays(todayIn(timezone), 1);
}

export async function getLogs(req, res, next) {
  try {
    try {
      dateRange(req.query.from, req.query.to);
    } catch (error) {
      return res.status(error.status || 400).json({ message: error.message });
    }
    if (
      !isAllowedUserDate(req.query.from, req.user.timezone)
      || !isAllowedUserDate(req.query.to, req.user.timezone)
    ) {
      return res.status(400).json({ message: 'Log dates cannot be more than one day after today' });
    }
    const logs = await BlockLog.find({
      user: req.user._id,
      date: { $gte: req.query.from, $lte: req.query.to }
    }).sort({ date: 1 });
    return res.status(200).json(logs);
  } catch (error) {
    return next(error);
  }
}

export async function upsertLog(req, res, next) {
  try {
    const { date, block, status, note } = req.body;
    if (!isAllowedUserDate(date, req.user.timezone)) {
      return res.status(400).json({
        message: 'date must be valid and cannot be more than one day after today'
      });
    }
    const ownedBlock = await TimeBlock.exists({ _id: block, user: req.user._id });
    if (!ownedBlock) {
      return res.status(404).json({ message: 'Block not found' });
    }

    const log = await BlockLog.findOneAndUpdate(
      { user: req.user._id, date, block },
      { $set: { date, block, status, note } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    return res.status(200).json(log);
  } catch (error) {
    return next(error);
  }
}
