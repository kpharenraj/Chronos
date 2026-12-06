import dayjs from 'dayjs';

const priorityOrder = { high: 0, medium: 1, low: 2 };

export function getTodoDate(value) {
  if (!value) {
    return null;
  }

  const datePart = typeof value === 'string'
    ? value.slice(0, 10)
    : dayjs(value).format('YYYY-MM-DD');
  const date = dayjs(datePart);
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

export function isTodoOverdue(todo, today = dayjs().format('YYYY-MM-DD')) {
  const dueDate = getTodoDate(todo.dueDate);
  return Boolean(!todo.done && dueDate && dayjs(dueDate).isBefore(dayjs(today), 'day'));
}

export function formatTodoDate(value) {
  const date = getTodoDate(value);
  return date ? dayjs(date).format('D MMM YYYY') : '';
}
