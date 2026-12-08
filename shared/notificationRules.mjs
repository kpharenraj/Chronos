export function notificationMessage(type, blockTitle) {
  const title = blockTitle || 'Scheduled block';
  const messages = {
    'start-5': `Starting in 5 minutes: ${title}`,
    start: `Time for ${title}`,
    'end-5': `${title} ends in 5 minutes`,
    'pick-first': `Pick your first task: ${title}`,
    'pick-next': 'Pick your next task'
  };
  return messages[type] || title;
}

export function createNotificationEvent({
  date,
  blockId,
  type,
  startTime,
  endTime,
  blockTitle,
  dueAt
}) {
  const message = notificationMessage(type, blockTitle);
  return {
    date,
    blockId: String(blockId),
    type,
    key: `${date}:${String(blockId)}:${type}:${startTime}:${endTime}`,
    tag: `chronos:${String(blockId)}:${type}`,
    dueAt,
    title: message,
    message,
    startTime,
    endTime
  };
}

export function buildBlockNotificationEvents({
  date,
  block,
  startAt,
  endAt,
  pending
}) {
  const blockId = String(block._id || block.id);
  const common = {
    date,
    blockId,
    startTime: block.startTime,
    endTime: block.endTime,
    blockTitle: block.title
  };
  const events = [
    createNotificationEvent({
      ...common,
      type: 'start-5',
      dueAt: startAt - 5 * 60 * 1000
    }),
    createNotificationEvent({
      ...common,
      type: block.type === 'flexible' ? 'pick-first' : 'start',
      dueAt: startAt
    })
  ];
  if (pending) {
    events.push(createNotificationEvent({
      ...common,
      type: 'end-5',
      dueAt: endAt - 5 * 60 * 1000
    }));
  }
  return events;
}
