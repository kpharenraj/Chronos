// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import blocksReducer from '../src/features/blocks/blocksSlice.js';
import { getSessionRemainingSeconds } from '../src/features/sessions/sessionUtils.js';
import TaskPickerDialog from '../src/components/TaskPickerDialog.jsx';
import TemplateLoaderDialog from '../src/components/TemplateLoaderDialog.jsx';
import Timetable from '../src/pages/Timetable.jsx';
import dayjs from 'dayjs';

vi.mock('../src/api/axios.js', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: [{ id: 'blank', name: 'Blank', blockCount: 0 }] }),
    post: vi.fn().mockResolvedValue({ data: { blocks: [], skipped: 0 } })
  }
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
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
    const user = userEvent.setup();
    const store = configureStore({
      reducer: { blocks: blocksReducer },
      preloadedState: {
        blocks: { items: [], loading: false, error: null }
      }
    });
    render(
      <Provider store={store}>
        <Timetable />
      </Provider>
    );

    await user.click(screen.getByRole('button', { name: 'Add block' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add block' });
    const timeInputs = dialog.querySelectorAll('input[type="time"]');
    fireEvent.change(timeInputs[0], {
      target: { value: '08:00' }
    });
    fireEvent.change(timeInputs[1], {
      target: { value: '09:00' }
    });
    await user.click(screen.getByRole('button', { name: 'Flexible (task pool)' }));
    fireEvent.change(dialog.querySelectorAll('input[type="text"]')[1], {
      target: { value: 'DSA' }
    });
    fireEvent.change(dialog.querySelector('input[type="number"]'), {
      target: { value: '75' }
    });

    expect(within(dialog).getByText('Planned 75 / 60 min, 0 min free')).not.toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Save' }).disabled).toBe(true);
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
    const now = dayjs('2026-12-08T10:00:00.000Z');
    const paused = {
      plannedMinutes: 30,
      spentSeconds: 600,
      status: 'paused',
      lastResumedAt: null
    };
    expect(getSessionRemainingSeconds(paused, now)).toBe(1200);

    const running = {
      ...paused,
      status: 'active',
      lastResumedAt: now.subtract(90, 'second').toISOString()
    };
    expect(getSessionRemainingSeconds(running, now)).toBe(1110);
    const refreshed = JSON.parse(JSON.stringify(running));
    expect(getSessionRemainingSeconds(refreshed, now)).toBe(1110);
  });
});
