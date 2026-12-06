import { BlockLog, TimeBlock } from '../models/index.js';

const blockFields = ['title', 'startTime', 'endTime', 'category', 'daysOfWeek', 'color'];

function pickFields(source, fields) {
  const body = source ?? {};
  return Object.fromEntries(fields
    .filter((field) => Object.hasOwn(body, field))
    .map((field) => [field, body[field]]));
}

export function hasBlockOverlap(block, daysOfWeek, startTime, endTime) {
  return (block.daysOfWeek || []).some((day) => daysOfWeek.includes(day))
    && startTime < block.endTime
    && endTime > block.startTime;
}

function getBlockSignature(block) {
  return JSON.stringify([
    block.title,
    block.startTime,
    block.endTime,
    block.category ?? null
  ]);
}

function getSortedDays(days) {
  return [...new Set(days || [])].sort((left, right) => left - right);
}

function getBlockData(block) {
  const data = block.toObject();
  delete data._id;
  delete data.user;
  delete data.createdAt;
  delete data.updatedAt;
  delete data.__v;
  return data;
}

function sameDays(left, right) {
  return left.length === right.length && left.every((day, index) => day === right[index]);
}

function toPlannedBlock(plan) {
  return {
    ...plan.block.toObject(),
    daysOfWeek: [...plan.days].sort((left, right) => left - right)
  };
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
    if (candidates.some((block) => hasBlockOverlap(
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
    if (candidates.some((block) => hasBlockOverlap(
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

export async function copyDay(req, res, next) {
  try {
    const userId = req.user._id;
    const { fromDay } = req.body;
    const targetDays = getSortedDays(req.body.toDays);
    const replace = req.body.replace === true;
    const userBlocks = await TimeBlock.find({ user: userId });
    const sourceBlocks = userBlocks.filter(
      (block) => (block.daysOfWeek || []).includes(fromDay)
    );
    const plans = userBlocks.map((block) => {
      const originalDays = getSortedDays(block.daysOfWeek);
      return {
        block,
        signature: getBlockSignature(block),
        originalDays,
        days: new Set(replace
          ? originalDays.filter((day) => !targetDays.includes(day))
          : originalDays),
        created: false,
        remove: replace && originalDays.length > 0
          && originalDays.every((day) => targetDays.includes(day))
      };
    });

    const copyGroups = new Map();
    for (const sourceBlock of sourceBlocks) {
      const signature = getBlockSignature(sourceBlock);
      if (!copyGroups.has(signature)) {
        copyGroups.set(signature, {
          block: sourceBlock,
          targetDays: new Set()
        });
      }
      for (const day of targetDays) {
        copyGroups.get(signature).targetDays.add(day);
      }
    }

    const copyPlans = [];
    for (const [signature, group] of copyGroups) {
      const matchingPlans = plans.filter(
        (plan) => !plan.remove && plan.signature === signature
      );
      let plan = matchingPlans[0];
      if (plan) {
        for (const duplicate of matchingPlans.slice(1)) {
          for (const day of duplicate.days) {
            plan.days.add(day);
          }
          duplicate.remove = true;
        }
        for (const day of group.targetDays) {
          plan.days.add(day);
        }
      } else {
        plan = {
          block: group.block,
          signature,
          originalDays: [],
          days: new Set(group.targetDays),
          created: true,
          remove: false
        };
        plans.push(plan);
      }
      copyPlans.push({ plan, targetDays: [...group.targetDays] });
    }

    const finalPlans = plans.filter(
      (plan) => !plan.remove && (plan.created || plan.days.size > 0)
    );
    for (const { plan, targetDays: copiedDays } of copyPlans) {
      const copiedBlock = toPlannedBlock(plan);
      const overlaps = finalPlans.some((otherPlan) => (
        otherPlan !== plan
        && hasBlockOverlap(
          toPlannedBlock(otherPlan),
          copiedDays,
          copiedBlock.startTime,
          copiedBlock.endTime
        )
      ));
      if (overlaps) {
        return res.status(400).json({
          message: 'Block overlaps another block on a shared day'
        });
      }
    }

    const operations = [];
    for (const plan of plans) {
      if (!plan.created && (plan.remove || plan.days.size === 0)) {
        operations.push({
          deleteOne: {
            filter: { _id: plan.block._id, user: userId }
          }
        });
        continue;
      }
      if (plan.created) {
        operations.push({
          insertOne: {
            document: {
              ...getBlockData(plan.block),
              user: userId,
              daysOfWeek: [...plan.days].sort((left, right) => left - right)
            }
          }
        });
        continue;
      }

      const updatedDays = [...plan.days].sort((left, right) => left - right);
      if (!sameDays(plan.originalDays, updatedDays)) {
        operations.push({
          updateOne: {
            filter: { _id: plan.block._id, user: userId },
            update: { $set: { daysOfWeek: updatedDays } }
          }
        });
      }
    }

    if (operations.length > 0) {
      await TimeBlock.bulkWrite(operations);
    }
    const blocks = await TimeBlock.find({ user: userId }).sort({ startTime: 1 });
    return res.status(200).json({ blocks });
  } catch (error) {
    return next(error);
  }
}

export async function splitBlock(req, res, next) {
  try {
    const block = await TimeBlock.findOne({
      _id: req.params.id,
      user: req.user._id
    });
    if (!block) {
      return res.status(404).json({ message: 'Block not found' });
    }

    const days = getSortedDays(block.daysOfWeek);
    const { day } = req.body;
    if (!days.includes(day)) {
      return res.status(400).json({ message: 'Block does not run on the specified day' });
    }
    if (days.length === 1) {
      return res.status(200).json({ blocks: [block] });
    }

    block.daysOfWeek = days.filter((existingDay) => existingDay !== day);
    await block.save();
    const splitBlockDocument = await TimeBlock.create({
      ...getBlockData(block),
      user: req.user._id,
      daysOfWeek: [day]
    });
    return res.status(201).json({ blocks: [block, splitBlockDocument] });
  } catch (error) {
    return next(error);
  }
}

export async function clearDay(req, res, next) {
  try {
    const userId = req.user._id;
    const { day } = req.body;
    const blocks = await TimeBlock.find({
      user: userId,
      daysOfWeek: day
    });
    let updated = 0;
    let deleted = 0;
    const operations = blocks.map((block) => {
      const days = getSortedDays(block.daysOfWeek).filter(
        (existingDay) => existingDay !== day
      );
      if (days.length === 0) {
        deleted += 1;
        return {
          deleteOne: {
            filter: { _id: block._id, user: userId }
          }
        };
      }

      updated += 1;
      return {
        updateOne: {
          filter: { _id: block._id, user: userId },
          update: { $set: { daysOfWeek: days } }
        }
      };
    });

    if (operations.length > 0) {
      await TimeBlock.bulkWrite(operations);
    }
    return res.status(200).json({ updated, deleted });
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
