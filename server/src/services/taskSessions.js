import { BlockLog, TaskSession, TimeBlock } from '../models/index.js';

function elapsedSecondsSince(resumedAt, now) {
  return Math.max(0, Math.floor((now.getTime() - resumedAt.getTime()) / 1000));
}

export function getCurrentSpentSeconds(session, now = new Date()) {
  if (session.status !== 'active' || !session.lastResumedAt) {
    return session.spentSeconds;
  }
  return session.spentSeconds + elapsedSecondsSince(session.lastResumedAt, now);
}

export async function markBlockDoneIfTasksComplete(session) {
  const block = await TimeBlock.findOne({
    _id: session.block,
    user: session.user,
    type: 'flexible'
  });
  if (!block || !block.tasks.length) {
    return;
  }
  const doneTaskIds = new Set((await TaskSession.find({
    user: session.user,
    date: session.date,
    block: session.block,
    status: 'done'
  }).distinct('taskId')).map(String));
  if (!block.tasks.every((task) => doneTaskIds.has(String(task._id)))) {
    return;
  }

  const filter = { user: session.user, date: session.date, block: session.block };
  try {
    await BlockLog.findOneAndUpdate(
      filter,
      { $set: { status: 'done' } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error?.code !== 11000) throw error;
    await BlockLog.updateOne(filter, { $set: { status: 'done' } });
  }
}

export async function settleTaskSession(session, now = new Date()) {
  if (session.status !== 'active' || !session.lastResumedAt) {
    return session;
  }
  const elapsed = elapsedSecondsSince(session.lastResumedAt, now);
  const plannedSeconds = session.plannedMinutes * 60;
  if (session.spentSeconds + elapsed < plannedSeconds) {
    return session;
  }

  const remainingSeconds = Math.max(0, plannedSeconds - session.spentSeconds);
  session.spentSeconds = plannedSeconds;
  session.status = 'done';
  session.endedAt = new Date(session.lastResumedAt.getTime() + remainingSeconds * 1000);
  session.lastResumedAt = null;
  await session.save();
  await markBlockDoneIfTasksComplete(session);
  return session;
}

export async function pauseActiveSession(session, now = new Date()) {
  await settleTaskSession(session, now);
  if (session.status !== 'active') {
    return session;
  }
  session.spentSeconds = Math.min(
    session.plannedMinutes * 60,
    getCurrentSpentSeconds(session, now)
  );
  session.status = 'paused';
  session.lastResumedAt = null;
  session.endedAt = null;
  await session.save();
  return session;
}

export function serializeTaskSession(session, now = new Date()) {
  const result = session.toObject();
  result.spentSeconds = Math.min(
    session.plannedMinutes * 60,
    getCurrentSpentSeconds(session, now)
  );
  return result;
}
