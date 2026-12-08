import { DayReview } from '../models/index.js';
import { addDays, dateRange, isValidDateStr, todayIn } from '../utils/dates.js';

function isAllowedUserDate(date, timezone) {
  return isValidDateStr(date) && date <= addDays(todayIn(timezone), 1);
}

export async function getReviews(req, res, next) {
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
      return res.status(400).json({ message: 'Review dates cannot be more than one day after today' });
    }
    const reviews = await DayReview.find({
      user: req.user._id,
      date: { $gte: req.query.from, $lte: req.query.to }
    }).sort({ date: 1 });
    return res.status(200).json(reviews);
  } catch (error) {
    return next(error);
  }
}

export async function upsertReview(req, res, next) {
  try {
    const { date, rating, reflection } = req.body;
    if (!isAllowedUserDate(date, req.user.timezone)) {
      return res.status(400).json({
        message: 'date must be valid and cannot be more than one day after today'
      });
    }
    const review = await DayReview.findOneAndUpdate(
      { user: req.user._id, date },
      { $set: { date, rating, reflection } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    return res.status(200).json(review);
  } catch (error) {
    return next(error);
  }
}
