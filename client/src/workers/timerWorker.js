let timerId = null;

self.onmessage = (event) => {
  if (timerId !== null) {
    clearTimeout(timerId);
  }
  const delayMs = Math.max(0, Number(event.data?.delayMs) || 0);
  timerId = setTimeout(() => {
    timerId = null;
    self.postMessage('complete');
  }, delayMs);
};
