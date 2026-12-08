import mongoose from 'mongoose';
import { TaskSession, TimeBlock } from '../models/index.js';
import {
  getCurrentSpentSeconds,
  markBlockDoneIfTasksComplete,
  pauseActiveSession,
  serializeTaskSession,
  settleTaskSession
} from '../services/taskSessions.js';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value) {
  if (typeof value !== 'string' || !datePattern.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function getWeekday(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function duplicateActiveError(error) {
  return error?.code === 11000
    && Object.keys(error.keyPattern || {}).some((key) => key === 'user');
}

async function findOwnedSession(id, userId) {
  return TaskSession.findOne({ _id: id, user: userId });
}

async function pauseOtherActiveSessions(userId, exceptId, now) {
  const active = await TaskSession.findOne({
    user: userId,
    status: 'active',
    ...(exceptId ? { _id: { $ne: exceptId } } : {})
  });
  if (active) {
    await pauseActiveSession(active, now);
  }
}

export async function getSessions(req, res, next) {
  try {
    if (req.query.from && !isValidDate(req.query.from)) {
      return res.status(400).json({ message: 'from must be a valid YYYY-MM-DD date' });
    }
    if (req.query.to && !isValidDate(req.query.to)) {
      return res.status(400).json({ message: 'to must be a valid YYYY-MM-DD date' });
    }
    if (req.query.from && req.query.to && req.query.from > req.query.to) {
      return res.status(400).json({ message: 'from must be on or before to' });
    }
    const filter = { user: req.user._id };
    if (req.query.from || req.query.to) {
      filter.date = {};
      if (req.query.from) filter.date.$gte = req.query.from;
      if (req.query.to) filter.date.$lte = req.query.to;
    }
    if (req.query.block) {
      if (!mongoose.isValidObjectId(req.query.block)) {
        return res.status(400).json({ message: 'block must be a valid MongoDB ObjectId' });
      }
      const ownedBlock = await TimeBlock.exists({
        _id: req.query.block,
        user: req.user._id
      });
      if (!ownedBlock) {
        return res.status(404).json({ message: 'Block not found' });
      }
      filter.block = req.query.block;
    }
    const sessions = await TaskSession.find(filter).sort({ date: 1, startedAt: 1 });
    const now = new Date();
    const results = [];
    for (const session of sessions) {
      await settleTaskSession(session, now);
      results.push(serializeTaskSession(session, now));
    }
    return res.status(200).json(results);
  } catch (error) {
    return next(error);
  }
}

export async function startSession(req, res, next) {
  try {
    const { date, block: blockId, taskId } = req.body;
    if (!isValidDate(date)) {
      return res.status(400).json({ message: 'date must be a valid YYYY-MM-DD date' });
    }
    if (!mongoose.isValidObjectId(blockId) || !mongoose.isValidObjectId(taskId)) {
      return res.status(400).json({ message: 'block and taskId must be valid MongoDB ObjectIds' });
    }
    const block = await TimeBlock.findOne({ _id: blockId, user: req.user._id });
    if (!block) {
      return res.status(404).json({ message: 'Block not found' });
    }
    if (block.type !== 'flexible') {
      return res.status(400).json({ message: 'Sessions can only be started for flexible blocks' });
    }
    if (!(block.daysOfWeek || []).includes(getWeekday(date))) {
      return res.status(400).json({ message: 'Block does not run on this date' });
    }
    const task = block.tasks.id(taskId);
    if (!task) {
      return res.status(404).json({ message: 'Task not found in block' });
    }

    const now = new Date();
    let session = await TaskSession.findOne({
      user: req.user._id,
      date,
      block: block._id,
      taskId
    });
    if (session) {
      await settleTaskSession(session, now);
      if (session.status === 'done' || session.status === 'skipped') {
        return res.status(409).json({ message: 'This task has already been completed or skipped' });
      }
      if (session.status === 'active') {
        return res.status(409).json({ message: 'This task session is already active' });
      }
      await pauseOtherActiveSessions(req.user._id, session._id, now);
      session.status = 'active';
      session.lastResumedAt = now;
      session.endedAt = null;
      await session.save();
      return res.status(200).json(serializeTaskSession(session, now));
    }

    await pauseOtherActiveSessions(req.user._id, null, now);
    session = await TaskSession.create({
      user: req.user._id,
      date,
      block: block._id,
      taskId: task._id,
      taskTitle: task.title,
      plannedMinutes: task.minutes,
      category: task.category || block.category,
      status: 'active',
      lastResumedAt: now,
      startedAt: now
    });
    return res.status(201).json(serializeTaskSession(session, now));
  } catch (error) {
    if (duplicateActiveError(error)) {
      return res.status(409).json({ message: 'Another task session is active' });
    }
    return next(error);
  }
}

async function prepareSession(id, userId, res) {
  const session = await findOwnedSession(id, userId);
  if (!session) {
    res.status(404).json({ message: 'Session not found' });
    return null;
  }
  await settleTaskSession(session);
  return session;
}

export async function pauseSession(req, res, next) {
  try {
    const session = await prepareSession(req.params.id, req.user._id, res);
    if (!session) return undefined;
    if (session.status !== 'active') {
      return res.status(409).json({ message: 'Only active sessions can be paused' });
    }
    await pauseActiveSession(session);
    return res.status(200).json(serializeTaskSession(session));
  } catch (error) {
    return next(error);
  }
}

export async function resumeSession(req, res, next) {
  try {
    const session = await prepareSession(req.params.id, req.user._id, res);
    if (!session) return undefined;
    if (session.status !== 'paused') {
      return res.status(409).json({ message: 'Only paused sessions can be resumed' });
    }
    if (session.spentSeconds >= session.plannedMinutes * 60) {
      session.spentSeconds = session.plannedMinutes * 60;
      session.status = 'done';
      session.endedAt = new Date();
      await session.save();
      await markBlockDoneIfTasksComplete(session);
      return res.status(200).json(serializeTaskSession(session));
    }
    const now = new Date();
    await pauseOtherActiveSessions(req.user._id, session._id, now);
    session.status = 'active';
    session.lastResumedAt = now;
    session.endedAt = null;
    await session.save();
    return res.status(200).json(serializeTaskSession(session, now));
  } catch (error) {
    if (duplicateActiveError(error)) {
      return res.status(409).json({ message: 'Another task session is active' });
    }
    return next(error);
  }
}

export async function completeSession(req, res, next) {
  try {
    const session = await prepareSession(req.params.id, req.user._id, res);
    if (!session) return undefined;
    if (!['active', 'paused'].includes(session.status)) {
      return res.status(409).json({ message: 'This session cannot be completed' });
    }
    const now = new Date();
    if (session.status === 'active') {
      session.spentSeconds = Math.min(
        session.plannedMinutes * 60,
        getCurrentSpentSeconds(session, now)
      );
    } else {
      session.spentSeconds = Math.min(
        session.plannedMinutes * 60,
        session.spentSeconds
      );
    }
    session.status = 'done';
    session.lastResumedAt = null;
    session.endedAt = now;
    await session.save();
    await markBlockDoneIfTasksComplete(session);
    return res.status(200).json(serializeTaskSession(session, now));
  } catch (error) {
    return next(error);
  }
}

export async function skipSession(req, res, next) {
  try {
    const { reason } = req.body;
    if (typeof reason !== 'string' || !reason.trim()) {
      return res.status(400).json({ message: 'reason is required' });
    }
    const session = await prepareSession(req.params.id, req.user._id, res);
    if (!session) return undefined;
    if (!['active', 'paused'].includes(session.status)) {
      return res.status(409).json({ message: 'This session cannot be skipped' });
    }
    const now = new Date();
    if (session.status === 'active') {
      session.spentSeconds = Math.min(
        session.plannedMinutes * 60,
        getCurrentSpentSeconds(session, now)
      );
    } else {
      session.spentSeconds = Math.min(
        session.plannedMinutes * 60,
        session.spentSeconds
      );
    }
    session.status = 'skipped';
    session.skipReason = reason.trim();
    session.lastResumedAt = null;
    session.endedAt = now;
    await session.save();
    return res.status(200).json(serializeTaskSession(session, now));
  } catch (error) {
    return next(error);
  }
}
