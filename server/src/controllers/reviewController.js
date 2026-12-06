import { DayReview } from '../models/index.js';

export async function getReviews(req, res, next) {
  try {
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
