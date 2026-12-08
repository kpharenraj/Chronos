import api from '../api/axios.js';

let offset = null;
let bestRtt = Infinity;
let running = false;
let syncInFlight = null;
let syncInterval = null;
const listeners = new Set();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function serverNow() {
  return offset === null ? null : Date.now() + offset;
}

export function getServerClockOffset() {
  return offset;
}

export function subscribeServerClock(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function observeServerTime(serverTimestamp, rtt = 0) {
  const serverMilliseconds = Date.parse(serverTimestamp);
  if (!Number.isFinite(serverMilliseconds) || !Number.isFinite(rtt) || rtt < 0) {
    return false;
  }
  if (rtt >= bestRtt) {
    return false;
  }
  bestRtt = rtt;
  offset = serverMilliseconds + rtt / 2 - Date.now();
  notifyListeners();
  return true;
}

export async function resyncServerClock() {
  if (syncInFlight) return syncInFlight;
  bestRtt = Infinity;
  syncInFlight = Promise.allSettled(
    Array.from({ length: 3 }, async () => {
      const requestStartedAt = performance.now();
      const response = await api.get('/time');
      const rtt = performance.now() - requestStartedAt;
      observeServerTime(response.data.now, rtt);
    })
  ).then((results) => {
    const failures = results.filter((result) => result.status === 'rejected');
    for (const failure of failures) {
      console.error('Could not synchronize the server clock', failure.reason);
    }
    return offset;
  }).finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    void resyncServerClock();
  }
}

export function startServerClock() {
  if (running) return;
  running = true;
  void resyncServerClock();
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('online', resyncServerClock);
  syncInterval = window.setInterval(() => {
    void resyncServerClock();
  }, 10 * 60 * 1000);
}

export function stopServerClock() {
  if (!running) return;
  running = false;
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  window.removeEventListener('online', resyncServerClock);
  window.clearInterval(syncInterval);
  syncInterval = null;
}
