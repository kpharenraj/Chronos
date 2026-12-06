import { BlockLog, TimeBlock } from '../models/index.js';

export async function getLogs(req, res, next) {
  try {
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
