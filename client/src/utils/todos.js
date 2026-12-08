import dayjs from 'dayjs';
import { DEFAULT_TIMEZONE, formatDate, todayStr } from './time.js';

const priorityOrder = { high: 0, medium: 1, low: 2 };

export function getTodoDate(value) {
  if (!value) {
    return null;
  }

  const datePart = typeof value === 'string'
    ? value.slice(0, 10)
    : formatDate(value, 'YYYY-MM-DD');
  const date = dayjs.utc(datePart);
  return date.isValid() ? date.format('YYYY-MM-DD') : null;
}

export function sortTodos(todos, sortBy = 'priority') {
  return todos.slice().sort((left, right) => {
    const leftDate = getTodoDate(left.dueDate);
    const rightDate = getTodoDate(right.dueDate);
    const dateComparison = leftDate === rightDate
      ? 0
      : leftDate === null
        ? 1
        : rightDate === null
          ? -1
          : leftDate.localeCompare(rightDate);
    const priorityComparison = (
      (priorityOrder[left.priority] ?? 1) - (priorityOrder[right.priority] ?? 1)
    );
    const primaryComparison = sortBy === 'dueDate'
      ? dateComparison || priorityComparison
      : priorityComparison || dateComparison;

    return primaryComparison || left.title.localeCompare(right.title);
  });
}

export function isTodoOverdue(todo, today = todayStr(DEFAULT_TIMEZONE)) {
  const dueDate = getTodoDate(todo.dueDate);
  return Boolean(!todo.done && dueDate && dueDate < today);
}

export function formatTodoDate(value) {
  const date = getTodoDate(value);
  return date ? dayjs.utc(date).format('D MMM YYYY') : '';
}
