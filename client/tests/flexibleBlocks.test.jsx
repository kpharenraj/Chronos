// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import blocksReducer from '../src/features/blocks/blocksSlice.js';
import authReducer, { updatePreferences } from '../src/features/auth/authSlice.js';
import logsReducer from '../src/features/logs/logsSlice.js';
import todosReducer from '../src/features/todos/todosSlice.js';
import goalsReducer from '../src/features/goals/goalsSlice.js';
import sessionsReducer from '../src/features/sessions/sessionsSlice.js';
import { getSessionRemainingSeconds } from '../src/features/sessions/sessionUtils.js';
import TaskPickerDialog from '../src/components/TaskPickerDialog.jsx';
import TemplateLoaderDialog from '../src/components/TemplateLoaderDialog.jsx';
import TimeField from '../src/components/TimeField.jsx';
import Timetable from '../src/pages/Timetable.jsx';
import Today from '../src/pages/Today.jsx';
import Settings from '../src/pages/Settings.jsx';
import ThemeModeProvider from '../src/components/ThemeModeProvider.jsx';
import useNow from '../src/hooks/useNow.js';
import dayjs from 'dayjs';
import { todayStr, weekdayOf } from '../src/utils/time.js';
import { isTodoOverdue } from '../src/utils/todos.js';
import { formatRange, formatTime, parse12h } from '../src/utils/timeFormat.js';
import api from '../src/api/axios.js';

vi.mock('../src/api/axios.js', () => ({
  default: {
    get: vi.fn((path) => Promise.resolve({
      data: path === '/templates' ? [{ id: 'blank', name: 'Blank', blockCount: 0 }] : []
    })),
    post: vi.fn().mockResolvedValue({ data: { blocks: [], skipped: 0 } }),
    patch: vi.fn().mockResolvedValue({
      data: { user: { timezone: 'Asia/Kolkata', timeFormat: '24h' } }
    })
  }
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
  api.get.mockImplementation((path) => Promise.resolve({
    data: path === '/templates' ? [{ id: 'blank', name: 'Blank', blockCount: 0 }] : []
  }));
  api.post.mockResolvedValue({ data: { blocks: [], skipped: 0 } });
  api.patch.mockResolvedValue({
    data: { user: { timezone: 'Asia/Kolkata', timeFormat: '24h' } }
  });
});

function LocalDayProbe() {
  const now = useNow();
  return <span data-testid="local-day">{todayStr('Asia/Kolkata', now)}</span>;
}

function makeStore({ blocks = [], timeFormat = '12h' } = {}) {
  return configureStore({
    reducer: {
      auth: authReducer,
      blocks: blocksReducer,
      logs: logsReducer,
      todos: todosReducer,
      goals: goalsReducer,
      sessions: sessionsReducer
    },
    preloadedState: {
      auth: {
        data: { timezone: 'Asia/Kolkata', timeFormat },
        loading: false,
        error: null,
        timezoneSaving: false,
        timezoneError: null,
        preferencesSaving: false,
        preferencesError: null
      },
      blocks: { items: blocks, loading: false, error: null }
    }
  });
}

async function selectOption(user, label, option) {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option, exact: true }));
}

function setTimeFormat(store, timeFormat) {
  const user = store.getState().auth.data;
  store.dispatch(updatePreferences.fulfilled(
    { ...user, timeFormat },
    `test-${timeFormat}`,
    { timeFormat }
  ));
}

describe('saved timezone date handling', () => {
  it('uses the saved timezone rather than the browser timezone', () => {
    const instant = dayjs.utc('2026-12-07T19:00:00.000Z');
    expect(todayStr('Asia/Kolkata', instant)).toBe('2026-12-08');
    expect(todayStr('America/Los_Angeles', instant)).toBe('2026-12-07');
    const todo = { dueDate: '2026-12-08' };
    const beforeLocalMidnight = dayjs.utc('2026-12-08T18:29:00.000Z');
    const afterLocalMidnight = dayjs.utc('2026-12-08T18:31:00.000Z');
    expect(isTodoOverdue(todo, todayStr('Asia/Kolkata', beforeLocalMidnight))).toBe(false);
    expect(isTodoOverdue(todo, todayStr('Asia/Kolkata', afterLocalMidnight))).toBe(true);
  });

  it('refreshes the displayed day at local midnight', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-07T18:29:00.000Z'));
    const store = configureStore({
      reducer: {
        auth: (state = { data: { timezone: 'Asia/Kolkata' } }) => state
      }
    });
    render(
      <Provider store={store}>
        <LocalDayProbe />
      </Provider>
    );
    expect(screen.getByTestId('local-day').textContent).toBe('2026-12-07');

    await act(async () => {
      vi.advanceTimersByTime(60_020);
    });
    expect(screen.getByTestId('local-day').textContent).toBe('2026-12-08');
  });
});

describe('time formatting and 12-hour input', () => {
  it('formats all edge clock values and ranges', () => {
    const cases = [
      ['00:00', '12:00 AM'],
      ['00:30', '12:30 AM'],
      ['11:59', '11:59 AM'],
      ['12:00', '12:00 PM'],
      ['12:30', '12:30 PM'],
      ['13:00', '1:00 PM'],
      ['23:59', '11:59 PM']
    ];
    for (const [time, expected] of cases) {
      expect(formatTime(time, '12h')).toBe(expected);
      expect(formatTime(time, '24h')).toBe(time);
    }
    expect(formatRange('18:00', '23:00')).toBe('6:00 PM - 11:00 PM');
  });

  it('round-trips every minute and converts the noon and midnight boundaries', () => {
    for (let minuteOfDay = 0; minuteOfDay < 24 * 60; minuteOfDay += 1) {
      const hour24 = Math.floor(minuteOfDay / 60);
      const minute = String(minuteOfDay % 60).padStart(2, '0');
      const hour12 = hour24 % 12 || 12;
      const ampm = hour24 < 12 ? 'AM' : 'PM';
      expect(parse12h(hour12, minute, ampm))
        .toBe(`${String(hour24).padStart(2, '0')}:${minute}`);
    }
    expect(parse12h('12', '00', 'AM')).toBe('00:00');
    expect(parse12h('12', '30', 'AM')).toBe('00:30');
    expect(parse12h('12', '00', 'PM')).toBe('12:00');
  });

  it('emits 24-hour values from the hour selector and AM/PM toggle', async () => {
    const user = userEvent.setup({ delay: 0 });
    const onChange = vi.fn();
    render(<TimeField label="Test time" value="" onChange={onChange} />);

    await selectOption(user, 'Test time hour', '12');
    expect(onChange).toHaveBeenLastCalledWith('00:00');
    await user.click(screen.getByRole('button', { name: 'PM' }));
    expect(onChange).toHaveBeenLastCalledWith('12:00');
  });
});

describe('task picker', () => {
  it('cannot be dismissed by Escape or backdrop and skips only with a reason', async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn();
    const onSkip = vi.fn();
    const task = { _id: 'task-1', title: 'DSA', minutes: 45 };
    render(
      <TaskPickerDialog
        open
        blockTitle="Evening"
        tasks={[task]}
        onChoose={onChoose}
        onSkip={onSkip}
      />
    );
    const dialog = screen.getByRole('dialog', { name: /Pick a task for Evening/ });

    await user.keyboard('{Escape}');
    expect(document.body.contains(dialog)).toBe(true);
    fireEvent.click(document.querySelector('.MuiBackdrop-root'));
    expect(document.body.contains(dialog)).toBe(true);
    expect(within(dialog).queryByRole('button', { name: /close/i })).toBeNull();

    await user.click(within(dialog).getByRole('button', { name: 'Skip a task' }));
    const reason = within(dialog).getByRole('textbox', { name: 'Reason' });
    const record = within(dialog).getByRole('button', { name: 'Record skip' });
    expect(record.disabled).toBe(true);
    await user.type(reason, 'Already completed elsewhere');
    expect(record.disabled).toBe(false);
    await user.click(record);
    expect(onSkip).toHaveBeenCalledWith(task, 'Already completed elsewhere');
    expect(onChoose).not.toHaveBeenCalled();
    expect(document.body.contains(dialog)).toBe(true);
  });

  it('starts a selected task without offering a dismiss action', async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn();
    const task = { _id: 'task-2', title: 'GATE', minutes: 60 };
    render(
      <TaskPickerDialog
        open
        blockTitle="Evening"
        tasks={[task]}
        onChoose={onChoose}
        onSkip={vi.fn()}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Start GATE' }));
    expect(onChoose).toHaveBeenCalledWith(task);
  });
});

describe('flexible block editor', () => {
  it('disables Save when planned task minutes exceed the block duration', async () => {
    const user = userEvent.setup({ delay: 0 });
    const store = makeStore();
    render(
      <Provider store={store}>
        <Timetable />
      </Provider>
    );

    await user.click(screen.getByRole('button', { name: 'Add block' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add block' });
    await selectOption(user, 'Start time hour', '8');
    await selectOption(user, 'End time hour', '9');
    await user.click(screen.getByRole('button', { name: 'Flexible (task pool)' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Task title' }), 'DSA');
    fireEvent.change(within(dialog).getByRole('spinbutton', { name: 'Minutes' }), {
      target: { value: '75' }
    });

    expect(within(dialog).getByText('Planned 75 / 60 min, 0 min free')).not.toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Save' }).disabled).toBe(true);
  }, 20000);

  it('sends canonical HH:mm values to the block API', async () => {
    const user = userEvent.setup({ delay: 0 });
    const store = makeStore();
    render(
      <Provider store={store}>
        <Timetable />
      </Provider>
    );

    await user.click(screen.getByRole('button', { name: 'Add block' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add block' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Evening');

    await selectOption(user, 'Start time hour', '6');
    await selectOption(user, 'Start time minute', '05');
    await user.click(within(dialog).getByRole('group', { name: 'Start time AM/PM' })
      .querySelector('button[value="PM"]'));
    await selectOption(user, 'End time hour', '7');
    await selectOption(user, 'End time minute', '15');
    await user.click(within(dialog).getByRole('group', { name: 'End time AM/PM' })
      .querySelector('button[value="PM"]'));

    await selectOption(user, 'Category', 'Study');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(api.post).toHaveBeenCalledWith('/blocks', expect.objectContaining({
      startTime: '18:05',
      endTime: '19:15'
    }));
  }, 20000);

  it('offers the eight palette swatches and saves the selected color', async () => {
    const user = userEvent.setup({ delay: 0 });
    const store = makeStore();
    render(
      <Provider store={store}>
        <Timetable />
      </Provider>
    );

    await user.click(screen.getByRole('button', { name: 'Add block' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add block' });
    expect(within(dialog).getAllByRole('button', { name: /Select .* color/ })).toHaveLength(8);
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Color test');
    await selectOption(user, 'Start time hour', '8');
    await selectOption(user, 'End time hour', '9');
    await selectOption(user, 'Category', 'Study');
    await user.click(within(dialog).getByRole('button', { name: 'Select Cyan color' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(api.post).toHaveBeenCalledWith('/blocks', expect.objectContaining({
      color: '#06B6D4'
    }));
  }, 20000);
});

describe('user time format preference', () => {
  it('renders Today and Timetable ranges in the selected format', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-08T12:30:00.000Z'));
    const day = weekdayOf(todayStr('Asia/Kolkata', dayjs.utc('2026-12-08T12:30:00.000Z')));
    const blocks = [
      {
        _id: 'current',
        title: 'Current block',
        startTime: '18:00',
        endTime: '20:00',
        category: 'Routine',
        daysOfWeek: [day],
        type: 'fixed',
        tasks: [],
        color: '#123456'
      },
      {
        _id: 'next',
        title: 'Next block',
        startTime: '20:15',
        endTime: '21:00',
        category: 'Study',
        daysOfWeek: [day],
        type: 'fixed',
        tasks: [],
        color: '#654321'
      }
    ];
    api.get.mockImplementation((path) => Promise.resolve({
      data: path === '/blocks'
        ? blocks
        : path === '/templates'
          ? [{ id: 'blank', name: 'Blank', blockCount: 0 }]
          : []
    }));
    const store = makeStore({ blocks });
    const view = render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route element={<Outlet context={{ permission: 'unsupported', requestPermission: vi.fn() }} />}>
              <Route path="/" element={<Today />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </Provider>
    );

    expect(await screen.findByText('6:00:00 PM')).not.toBeNull();
    expect(screen.getAllByText('6:00 PM - 8:00 PM').length).toBeGreaterThan(0);
    expect(screen.getAllByText('8:15 PM - 9:00 PM').length).toBeGreaterThan(0);

    setTimeFormat(store, '24h');
    expect(await screen.findByText('18:00:00')).not.toBeNull();
    expect((await screen.findAllByText('18:00 - 20:00')).length).toBeGreaterThan(0);

    view.unmount();
    const timetable = render(
      <Provider store={store}>
        <Timetable />
      </Provider>
    );
    expect(screen.getAllByText('18:00 - 20:00').length).toBeGreaterThan(0);
    act(() => setTimeFormat(store, '12h'));
    expect((await screen.findAllByText('6:00 PM - 8:00 PM')).length).toBeGreaterThan(0);
    timetable.unmount();
  }, 20000);

  it('saves a selected clock format through the preferences API', async () => {
    const user = userEvent.setup({ delay: 0 });
    const store = makeStore();
    render(
      <Provider store={store}>
        <ThemeModeProvider>
          <Settings />
        </ThemeModeProvider>
      </Provider>
    );

    await user.click(screen.getByRole('button', { name: '24-hour' }));
    await vi.waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/auth/preferences', { timeFormat: '24h' });
      expect(store.getState().auth.data.timeFormat).toBe('24h');
    });
  });
});

describe('template replacement confirmation', () => {
  it('downloads the current blocks before requiring confirmation to replace', async () => {
    const user = userEvent.setup();
    const blocks = [{ _id: 'block-1', title: 'Keep as backup' }];
    const downloadBackup = vi.fn();
    const onApply = vi.fn();
    render(
      <TemplateLoaderDialog
        open
        templates={[{ id: 'student', name: 'Student', blockCount: 10 }]}
        blocks={blocks}
        downloadBackup={downloadBackup}
        onApply={onApply}
        onClose={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Replace' }));
    expect(downloadBackup).toHaveBeenCalledWith(blocks);
    const apply = screen.getByRole('button', { name: 'Apply template' });
    expect(apply.disabled).toBe(true);
    await user.click(screen.getByRole('checkbox', {
      name: /downloaded a backup and want to replace my blocks/i
    }));
    expect(apply.disabled).toBe(false);
    await user.click(apply);
    expect(onApply).toHaveBeenCalledWith({
      template: 'student',
      mode: 'replace',
      confirm: true
    });
  });
});

describe('server-clock task countdown', () => {
  it('handles paused, running, and refreshed active sessions', () => {
    const deviceNow = Date.parse('2026-12-08T10:00:00.000Z');
    const serverNow = deviceNow + 7000;
    const paused = {
      plannedMinutes: 30,
      spentSeconds: 600,
      status: 'paused',
      lastResumedAt: null
    };
    expect(getSessionRemainingSeconds(paused, serverNow)).toBe(1200);

    const running = {
      ...paused,
      status: 'active',
      lastResumedAt: new Date(serverNow - 90_000).toISOString()
    };
    expect(getSessionRemainingSeconds(running, serverNow)).toBe(1110);
    const refreshed = JSON.parse(JSON.stringify(running));
    expect(getSessionRemainingSeconds(refreshed, serverNow)).toBe(1110);
  });
});
