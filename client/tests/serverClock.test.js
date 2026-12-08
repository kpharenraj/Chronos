// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  observeServerTime,
  resyncServerClock,
  serverNow,
  startServerClock,
  stopServerClock
} from '../src/utils/serverClock.js';
import api from '../src/api/axios.js';

vi.mock('../src/api/axios.js', () => ({
  default: {
    get: vi.fn(() => Promise.resolve({ data: { now: new Date().toISOString() } }))
  }
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-08T12:00:00.000Z'));
  api.get.mockImplementation(() => Promise.resolve({
    data: { now: new Date().toISOString() }
  }));
});

afterEach(() => {
  stopServerClock();
  delete document.visibilityState;
  vi.useRealTimers();
});

describe('shared server clock', () => {
  it('keeps the lowest-RTT sample', () => {
    const localNow = Date.now();
    expect(observeServerTime(new Date(localNow + 1000).toISOString(), 100)).toBe(true);
    const firstOffset = serverNow() - Date.now();
    expect(observeServerTime(new Date(localNow + 2000).toISOString(), 20)).toBe(true);
    const bestOffset = serverNow() - Date.now();
    expect(bestOffset).not.toBe(firstOffset);
    expect(observeServerTime(new Date(localNow + 3000).toISOString(), 50)).toBe(false);
    expect(serverNow() - Date.now()).toBe(bestOffset);
  });

  it('samples three times at startup and resyncs on visibility, online, and every ten minutes', async () => {
    startServerClock();
    await resyncServerClock();
    expect(api.get).toHaveBeenCalledTimes(3);
    expect(serverNow()).not.toBeNull();

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible'
    });
    document.dispatchEvent(new Event('visibilitychange'));
    await resyncServerClock();
    expect(api.get).toHaveBeenCalledTimes(6);

    window.dispatchEvent(new Event('online'));
    await resyncServerClock();
    expect(api.get).toHaveBeenCalledTimes(9);

    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(api.get).toHaveBeenCalledTimes(12);
  });
});
