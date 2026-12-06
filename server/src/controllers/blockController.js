import { BlockLog, TimeBlock } from '../models/index.js';

const blockFields = ['title', 'startTime', 'endTime', 'category', 'daysOfWeek', 'color'];

function pickFields(source, fields) {
  const body = source ?? {};
  return Object.fromEntries(fields
    .filter((field) => Object.hasOwn(body, field))
    .map((field) => [field, body[field]]));
}

function hasOverlap(block, daysOfWeek, startTime, endTime) {
  return block.daysOfWeek.some((day) => daysOfWeek.includes(day))
    && startTime < block.endTime
    && endTime > block.startTime;
}

export async function getBlocks(req, res, next) {
  try {
    const blocks = await TimeBlock.find({ user: req.user._id }).sort({ startTime: 1 });
    return res.status(200).json(blocks);
  } catch (error) {
    return next(error);
  }
}

export async function createBlock(req, res, next) {
  try {
    const data = pickFields(req.body, blockFields);
    const candidates = await TimeBlock.find({
      user: req.user._id,
      daysOfWeek: { $in: data.daysOfWeek }
    });
    if (candidates.some((block) => hasOverlap(
      block, data.daysOfWeek, data.startTime, data.endTime
    ))) {
      return res.status(400).json({ message: 'Block overlaps another block on a shared day' });
    }

    const block = await TimeBlock.create({ ...data, user: req.user._id });
    return res.status(201).json(block);
  } catch (error) {
    return next(error);
  }
}

export async function updateBlock(req, res, next) {
  try {
    const data = pickFields(req.body, blockFields);
    if (Object.keys(data).length === 0) {
      return res.status(400).json({ message: 'At least one block field is required' });
    }

    const existingBlock = await TimeBlock.findOne({ _id: req.params.id, user: req.user._id });
    if (!existingBlock) {
      return res.status(404).json({ message: 'Block not found' });
    }

    const updatedValues = { ...existingBlock.toObject(), ...data };
    if (updatedValues.endTime <= updatedValues.startTime) {
      return res.status(400).json({ message: 'endTime must be after startTime' });
    }

    const candidates = await TimeBlock.find({
      user: req.user._id,
      _id: { $ne: existingBlock._id },
      daysOfWeek: { $in: updatedValues.daysOfWeek }
    });
    if (candidates.some((block) => hasOverlap(
      block,
      updatedValues.daysOfWeek,
      updatedValues.startTime,
      updatedValues.endTime
    ))) {
      return res.status(400).json({ message: 'Block overlaps another block on a shared day' });
    }

    Object.assign(existingBlock, data);
    await existingBlock.save();
    return res.status(200).json(existingBlock);
  } catch (error) {
    return next(error);
  }
}

export async function deleteBlock(req, res, next) {
  try {
    const block = await TimeBlock.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id
    });
    if (!block) {
      return res.status(404).json({ message: 'Block not found' });
    }

    await BlockLog.deleteMany({ user: req.user._id, block: block._id });
    return res.status(200).json({ message: 'Block deleted' });
  } catch (error) {
    return next(error);
  }
}
