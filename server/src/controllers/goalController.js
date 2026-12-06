import { Goal } from '../models/index.js';

const goalFields = ['title', 'type', 'target', 'progress', 'unit', 'deadline'];

function pickFields(source) {
  const body = source ?? {};
  return Object.fromEntries(goalFields
    .filter((field) => Object.hasOwn(body, field))
    .map((field) => [field, body[field]]));
}

export async function getGoals(req, res, next) {
  try {
    const goals = await Goal.find({ user: req.user._id }).sort({ createdAt: -1 });
    return res.status(200).json(goals);
  } catch (error) {
    return next(error);
  }
}

export async function createGoal(req, res, next) {
  try {
    const goal = await Goal.create({ ...pickFields(req.body), user: req.user._id });
    return res.status(201).json(goal);
  } catch (error) {
    return next(error);
  }
}

export async function updateGoal(req, res, next) {
  try {
    const data = pickFields(req.body);
    if (Object.keys(data).length === 0) {
      return res.status(400).json({ message: 'At least one goal field is required' });
    }

    const goal = await Goal.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: data },
      { new: true, runValidators: true }
    );
    if (!goal) {
      return res.status(404).json({ message: 'Goal not found' });
    }
    return res.status(200).json(goal);
  } catch (error) {
    return next(error);
  }
}

export async function updateGoalProgress(req, res, next) {
  try {
    const { delta } = req.body;
    const goal = await Goal.findOneAndUpdate(
      {
        _id: req.params.id,
        user: req.user._id,
        progress: { $gte: delta === -1 ? 1 : 0 }
      },
      { $inc: { progress: delta } },
      { new: true, runValidators: true }
    );
    if (goal) {
      return res.status(200).json(goal);
    }

    const exists = await Goal.exists({ _id: req.params.id, user: req.user._id });
    if (!exists) {
      return res.status(404).json({ message: 'Goal not found' });
    }
    return res.status(400).json({ message: 'Goal progress cannot go below 0' });
  } catch (error) {
    return next(error);
  }
}

export async function deleteGoal(req, res, next) {
  try {
    const goal = await Goal.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!goal) {
      return res.status(404).json({ message: 'Goal not found' });
    }
    return res.status(200).json({ message: 'Goal deleted' });
  } catch (error) {
    return next(error);
  }
}
