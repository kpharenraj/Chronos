// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import authReducer from '../src/features/auth/authSlice.js';
import pomodoroReducer from '../src/features/pomodoro/pomodoroSlice.js';
import PomodoroTimer from '../src/components/PomodoroTimer.jsx';
import api from '../src/api/axios.js';
import { playBeep } from '../src/utils/beep.js';

const clock = vi.hoisted(() => ({
  offset: 0,
  listeners: new Set(),
  recorded: new Set(),
  resync: vi.fn()
}));

vi.mock('../src/utils/serverClock.js', () => ({
  serverNow: () => Date.now() + clock.offset,
  getServerClockOffset: () => clock.offset,
  subscribeServerClock: (listener) => {
    clock.listeners.add(listener);
    return () => clock.listeners.delete(listener);
  },
  resyncServerClock: () => {
    clock.resync();
    return Promise.resolve(Date.now() + clock.offset);
  },
  observeServerTime: vi.fn()
}));

vi.mock('../src/utils/beep.js', () => ({
  playBeep: vi.fn(),
  primeAudio: vi.fn()
}));

vi.mock('../src/api/axios.js', () => ({
  default: {
    get: vi.fn((path, config) => Promise.resolve({
      data: path === '/pomodoro'
        ? {
          counts: [{
            date: config.params.from,
            count: clock.recorded.size
          }],
          serverNow: new Date(Date.now() + clock.offset).toISOString()
        }
        : []
    })),
    post: vi.fn((path, session) => {
      clock.recorded.add(session.cycleId);
      return Promise.resolve({
        data: {
          session: { ...session, date: '2026-12-08' },
          serverNow: new Date(Date.now() + clock.offset).toISOString()
        }
      });
    })
  }
}));

function makeStore() {
  return configureStore({
    reducer: {
      auth: authReducer,
      pomodoro: pomodoroReducer
    },
    preloadedState: {
      auth: {
        data: {
          _id: 'user-1',
          timezone: 'Asia/Kolkata',
          timeFormat: '12h'
        },
        loading: false,
        error: null,
        timezoneSaving: false,
        timezoneError: null,
        preferencesSaving: false,
        preferencesError: null
      }
    }
  });
}

function renderTimer(store = makeStore()) {
  const view = render(
    <Provider store={store}>
      <PomodoroTimer isStudy />
    </Provider>
  );
  return { ...view, store };
}

function persistedState(now, overrides = {}) {
  return {
    phase: 'focus',
    status: 'running',
    endsAt: now + 15 * 60 * 1000,
    remainingMs: 15 * 60 * 1000,
    cycleId: 'restored-cycle',
    startedAt: new Date(now - 10 * 60 * 1000).toISOString(),
    ...overrides
  };
}

async function flushPromises() {
  await act(async () => {
    for (let index = 0; index < 12; index += 1) {
      await Promise.resolve();
    }
  });
}

async function advance(ms) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-08T12:00:00.000Z'));
  clock.offset = 0;
  clock.recorded.clear();
  clock.listeners.clear();
  clock.resync.mockClear();
  localStorage.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('timestamp-based Pomodoro timer', () => {
  it('keeps start, pause, resume, and reset accurate without counting reset sessions', async () => {
    renderTimer();
    expect(screen.getByText('25:00')).toBeTruthy();

    act(() => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    await advance(2250);
    expect(screen.getByText('24:58')).toBeTruthy();

    act(() => fireEvent.click(screen.getByRole('button', { name: 'Pause' })));
    const pausedValue = screen.getByText('24:58');
    await advance(20_000);
    expect(screen.getByText('24:58')).toBe(pausedValue);

    act(() => fireEvent.click(screen.getByRole('button', { name: 'Resume' })));
    await advance(1250);
    expect(screen.getByText('24:57')).toBeTruthy();
    act(() => fireEvent.click(screen.getByRole('button', { name: 'Reset' })));
    expect(screen.getByText('25:00')).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('restores a running cycle after a refresh without changing its remaining time', async () => {
    const now = Date.now();
    localStorage.setItem('chronos:pomodoro:user-1', JSON.stringify(
      persistedState(now, { endsAt: now + 44_321, remainingMs: 44_321 })
    ));
    const first = renderTimer();
    expect(screen.getByText('00:45')).toBeTruthy();
    first.unmount();

    renderTimer();
    expect(screen.getByText('00:45')).toBeTruthy();
  });

  it('completes after a 20-minute device sleep and counts a focus cycle once across instances', async () => {
    const now = Date.now();
    const state = persistedState(now, {
      endsAt: now + 5 * 60 * 1000,
      remainingMs: 5 * 60 * 1000,
      cycleId: 'sleep-cycle'
    });
    localStorage.setItem('chronos:pomodoro:user-1', JSON.stringify(state));
    const store = makeStore();
    renderTimer(store);
    renderTimer(store);
    await act(async () => {
      vi.setSystemTime(new Date(now + 20 * 60 * 1000));
      vi.advanceTimersByTime(250);
    });
    await flushPromises();

    expect(api.post).toHaveBeenCalledWith('/pomodoro', expect.objectContaining({
      cycleId: 'sleep-cycle',
      minutes: 25
    }));
    expect(clock.recorded.size).toBe(1);
    expect(playBeep).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText('Break').length).toBeGreaterThan(0);
  });

  it('does not count a break phase and resynchronizes on visibility changes', async () => {
    const now = Date.now();
    localStorage.setItem('chronos:pomodoro:user-1', JSON.stringify(
      persistedState(now, {
        phase: 'break',
        endsAt: now - 1,
        remainingMs: 0,
        cycleId: 'break-cycle',
        startedAt: null
      })
    ));
    renderTimer();
    await advance(250);
    await flushPromises();
    expect(api.post).not.toHaveBeenCalled();

    fireEvent(document, new Event('visibilitychange'));
    expect(clock.resync).toHaveBeenCalled();
  });

  it('uses the server offset when the device clock is seven seconds behind', async () => {
    clock.offset = 7000;
    const first = renderTimer();
    await fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await advance(1250);
    expect(screen.getByText('24:59')).toBeTruthy();
    first.unmount();

    renderTimer();
    expect(screen.getByText('24:59')).toBeTruthy();
  });
});
