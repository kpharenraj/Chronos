import dayjs from 'dayjs';
import {
  addDays,
  DEFAULT_TIMEZONE,
  formatDate,
  todayStr,
  weekdayOf
} from './time.js';

export function getGoalDate(value) {
  if (!value) {
    return null;
  }

  const datePart = typeof value === 'string'
    ? value.slice(0, 10)
    : formatDate(value, 'YYYY-MM-DD');
  const date = dayjs.utc(datePart);
  return date.isValid() ? date.format('YYYY-MM-DD') : null;
}

export function getDefaultGoalDeadline(type, reference = todayStr(DEFAULT_TIMEZONE)) {
  if (type === 'weekly') {
    return addDays(reference, -weekdayOf(reference));
  }
  if (type === 'monthly') {
    return dayjs.utc(reference).endOf('month').format('YYYY-MM-DD');
  }
  return reference;
}

export function isGoalComplete(goal) {
  return Number(goal.progress) >= Number(goal.target);
}

export function sortGoals(goals) {
  return goals.slice().sort((left, right) => {
    const completionComparison = Number(isGoalComplete(left)) - Number(isGoalComplete(right));
    if (completionComparison !== 0) {
      return completionComparison;
    }

    const leftDeadline = getGoalDate(left.deadline);
    const rightDeadline = getGoalDate(right.deadline);
    if (leftDeadline === rightDeadline) {
      return left.title.localeCompare(right.title);
    }
    if (leftDeadline === null) {
      return 1;
    }
    if (rightDeadline === null) {
      return -1;
    }
    return leftDeadline.localeCompare(rightDeadline) || left.title.localeCompare(right.title);
  });
}

export function getGoalDeadlineStatus(goal, today = todayStr(DEFAULT_TIMEZONE)) {
  const deadline = getGoalDate(goal.deadline);
  if (!deadline) {
    return null;
  }

  const daysRemaining = dayjs.utc(deadline).diff(dayjs.utc(today), 'day');
  if (daysRemaining < 0) {
    if (isGoalComplete(goal)) {
      return { label: `Due ${formatDate(deadline, 'D MMM YYYY')}`, overdue: false };
    }
    const daysOverdue = Math.abs(daysRemaining);
    return {
      label: `Overdue by ${daysOverdue} day${daysOverdue === 1 ? '' : 's'}`,
      overdue: true
    };
  }
  if (daysRemaining === 0) {
    return { label: 'Due today', overdue: false };
  }
  return {
    label: `${daysRemaining} day${daysRemaining === 1 ? '' : 's'} left`,
    overdue: false
  };
}
