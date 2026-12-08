// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { TextField } from '@mui/material';
import Layout from '../src/components/Layout.jsx';
import ResponsiveDialog from '../src/components/ResponsiveDialog.jsx';
import { createChronosTheme } from '../src/theme.js';

vi.mock('../src/components/ThemeModeProvider.jsx', () => ({
  useThemeMode: () => ({ resolvedMode: 'light', setThemeMode: vi.fn() })
}));
vi.mock('../src/components/DailyReviewDialog.jsx', () => ({ default: () => null }));
vi.mock('../src/components/PomodoroTimer.jsx', () => ({ default: () => null }));
vi.mock('../src/hooks/useBlockNotifications.js', () => ({
  default: () => ({
    permission: 'unsupported',
    supported: false,
    requestPermission: vi.fn(),
    sendTestNotification: vi.fn(),
    currentNotification: null,
    dismissNotification: vi.fn()
  })
}));
vi.mock('../src/hooks/usePushNotifications.js', () => ({
  default: () => ({
    active: false,
    permission: 'unsupported',
    status: 'unavailable',
    error: '',
    requestPermission: vi.fn(),
    setPushEnabled: vi.fn()
  })
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function mediaQuery(width, query) {
  const min = query.match(/min-width:\s*(\d+)px/);
  const max = query.match(/max-width:\s*(\d+)px/);
  return {
    matches: Boolean((!min || width >= Number(min[1])) && (!max || width <= Number(max[1]))),
    media: query,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn()
  };
}

function renderLayout(path = '/') {
  const store = configureStore({
    reducer: {
      auth: (state = {
        data: { _id: 'mobile-user', name: 'Mobile User', timezone: 'Asia/Kolkata' }
      }) => state,
      blocks: (state = { items: [] }) => state
    }
  });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={createTheme()}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<div>Today page content</div>} />
              <Route path="timetable" element={<div>Timetable page content</div>} />
              <Route path="todos" element={<div>Todos page content</div>} />
              <Route path="goals" element={<div>Goals page content</div>} />
              <Route path="reports" element={<div>Reports page content</div>} />
              <Route path="settings" element={<div>Settings page content</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </Provider>
  );
}

describe('mobile layout', () => {
  it.each([[320, 640], [360, 740], [390, 844], [430, 932], [844, 390]])(
    'keeps navigation and content contained at %i x %i',
    (width, height) => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
      vi.stubGlobal('matchMedia', (query) => mediaQuery(width, query));
      renderLayout();

      const nav = screen.getByRole('navigation', { name: 'Primary navigation' });
      const actions = within(nav).getAllByRole('button');
      expect(actions).toHaveLength(5);
      expect(actions.map((action) => action.textContent)).toEqual([
        'Today',
        'Timetable',
        'Todos',
        'Goals',
        'More'
      ]);
      for (const action of actions) {
        expect(window.getComputedStyle(action).minHeight).toBe('48px');
        expect(window.getComputedStyle(action).flexBasis).toBe('20%');
        expect(window.getComputedStyle(
          action.querySelector('.MuiBottomNavigationAction-label')
        ).whiteSpace).toBe('nowrap');
        expect(window.getComputedStyle(action.querySelector('svg')).fontSize).toBe('24px');
      }
      const main = screen.getByRole('main');
      expect(main.style.paddingBottom)
        .toContain('var(--bottom-nav-height)');
      expect(window.getComputedStyle(main).overflowX).toBe('clip');
    }
  );

  it('opens More with reports, settings, theme toggle, and logout', () => {
    vi.stubGlobal('matchMedia', (query) => mediaQuery(390, query));
    renderLayout();

    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByText('Reports')).toBeTruthy();
    expect(screen.getByText('Settings')).toBeTruthy();
    expect(screen.getByText('Switch to dark theme')).toBeTruthy();
    expect(screen.getByText('Logout')).toBeTruthy();
  });

  it('highlights More on reports and settings routes', () => {
    for (const path of ['/reports', '/settings']) {
      vi.stubGlobal('matchMedia', (query) => mediaQuery(390, query));
      const view = renderLayout(path);
      const nav = screen.getByRole('navigation', { name: 'Primary navigation' });
      expect(within(nav).getByRole('button', { name: 'More' }).className)
        .toContain('Mui-selected');
      view.unmount();
    }
  });

  it('uses fullscreen dialogs below 600px and keeps input text at 16px', () => {
    vi.stubGlobal('matchMedia', (query) => mediaQuery(390, query));
    render(
      <ThemeProvider theme={createChronosTheme('light')}>
        <ResponsiveDialog open>
          <div>
            <div>Mobile dialog body</div>
            <TextField label="Mobile input" />
          </div>
        </ResponsiveDialog>
      </ThemeProvider>
    );

    expect(screen.getByRole('dialog').className).toContain('MuiDialog-paperFullScreen');
    expect(window.getComputedStyle(
      within(screen.getByRole('dialog')).getByRole('textbox', { name: 'Mobile input' })
    ).fontSize)
      .toBe('16px');
  });
});
