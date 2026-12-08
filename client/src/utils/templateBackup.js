import { DEFAULT_TIMEZONE, todayStr } from './time.js';

export function downloadBlocksBackup(blocks, {
  documentObject = document,
  urlObject = URL,
  timezone = DEFAULT_TIMEZONE,
  date = todayStr(timezone)
} = {}) {
  const blob = new Blob([JSON.stringify(blocks, null, 2)], {
    type: 'application/json'
  });
  const url = urlObject.createObjectURL(blob);
  const link = documentObject.createElement('a');
  link.href = url;
  link.download = `chronos-blocks-${date}.json`;
  documentObject.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    urlObject.revokeObjectURL(url);
  }
}
