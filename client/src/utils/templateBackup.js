import dayjs from 'dayjs';

export function downloadBlocksBackup(blocks, {
  documentObject = document,
  urlObject = URL,
  date = dayjs()
} = {}) {
  const blob = new Blob([JSON.stringify(blocks, null, 2)], {
    type: 'application/json'
  });
  const url = urlObject.createObjectURL(blob);
  const link = documentObject.createElement('a');
  link.href = url;
  link.download = `chronos-blocks-${date.format('YYYY-MM-DD')}.json`;
  documentObject.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    urlObject.revokeObjectURL(url);
  }
}
