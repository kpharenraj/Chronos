// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import authReducer from '../src/features/auth/authSlice.js';
import ThemeModeProvider, { useThemeMode } from '../src/components/ThemeModeProvider.jsx';
import { BLOCK_COLOR_SWATCHES } from '../src/constants/blockColors.js';
import { getBlockColorStyle } from '../src/utils/blockColorStyle.js';
import { createChronosTheme } from '../src/theme.js';
import api from '../src/api/axios.js';

vi.mock('../src/api/axios.js', () => ({
  default: {
    patch: vi.fn(async (_path, preferences) => ({
      data: { user: { _id: 'theme-user', ...preferences } }
    }))
  }
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-theme-mode');
  vi.restoreAllMocks();
});

function makeStore(themeMode = 'system') {
  return configureStore({
    reducer: { auth: authReducer },
    preloadedState: {
      auth: {
        data: { _id: 'theme-user', themeMode },
        loading: false,
        error: null,
        preferencesSaving: false,
        preferencesError: null
      }
    }
  });
}

function mockColorScheme(initiallyDark = false) {
  const listeners = new Set();
  const media = {
    matches: initiallyDark,
    addEventListener: (_event, listener) => listeners.add(listener),
    removeEventListener: (_event, listener) => listeners.delete(listener)
  };
  vi.stubGlobal('matchMedia', vi.fn(() => media));
  return {
    setDark(value) {
      media.matches = value;
      listeners.forEach((listener) => listener({ matches: value }));
    }
  };
}

function ThemeProbe() {
  const { themeMode, resolvedMode, setThemeMode } = useThemeMode();
  return (
    <>
      <output data-testid="theme">{`${themeMode}:${resolvedMode}`}</output>
      <button onClick={() => setThemeMode('light')}>Choose light theme</button>
    </>
  );
}

function contrastRatio(left, right) {
  function luminance(hex) {
    const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
    const linear = channels.map((channel) => (
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    ));
    return (0.2126 * linear[0]) + (0.7152 * linear[1]) + (0.0722 * linear[2]);
  }
  const first = luminance(left);
  const second = luminance(right);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

describe('block color palette', () => {
  it('keeps text contrast at AA for every swatch and both themes', () => {
    expect(BLOCK_COLOR_SWATCHES).toHaveLength(8);
    for (const mode of ['light', 'dark']) {
      const theme = createChronosTheme(mode);
      for (const swatch of BLOCK_COLOR_SWATCHES) {
        const style = getBlockColorStyle(swatch.value, theme);
        expect(contrastRatio(style.background, style.text)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('outlines white and black blocks and accepts other valid hex values', () => {
    const lightWhite = getBlockColorStyle('#FFFFFF', createChronosTheme('light'));
    const darkBlack = getBlockColorStyle('#111111', createChronosTheme('dark'));
    expect(lightWhite.border).not.toBe(lightWhite.background);
    expect(darkBlack.border).not.toBe(darkBlack.background);
    expect(getBlockColorStyle('#123abc', createChronosTheme('light')).background).toBe('#123ABC');
  });
});

describe('theme preference and first paint', () => {
  it('follows System mode changes and lets the saved user preference win', async () => {
    const system = mockColorScheme(false);
    localStorage.setItem('chronos:theme', 'system');
    const view = render(
      <Provider store={makeStore('system')}>
        <ThemeModeProvider>
          <ThemeProbe />
        </ThemeModeProvider>
      </Provider>
    );
    expect(screen.getByTestId('theme').textContent).toBe('system:light');

    act(() => system.setDark(true));
    expect(screen.getByTestId('theme').textContent).toBe('system:dark');
    view.unmount();

    localStorage.setItem('chronos:theme', 'system');
    render(
      <Provider store={makeStore('dark')}>
        <ThemeModeProvider>
          <ThemeProbe />
        </ThemeModeProvider>
      </Provider>
    );
    await waitFor(() => {
      expect(screen.getByTestId('theme').textContent).toBe('dark:dark');
      expect(localStorage.getItem('chronos:theme')).toBe('dark');
    });
  });

  it('sets the saved preference locally and updates the server', async () => {
    mockColorScheme(true);
    render(
      <Provider store={makeStore('dark')}>
        <ThemeModeProvider>
          <ThemeProbe />
        </ThemeModeProvider>
      </Provider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Choose light theme' }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/auth/preferences', { themeMode: 'light' });
      expect(localStorage.getItem('chronos:theme')).toBe('light');
      expect(screen.getByTestId('theme').textContent).toBe('light:light');
    });
  });

  it('runs the inline theme bootstrap before React renders', () => {
    mockColorScheme(false);
    localStorage.setItem('chronos:theme', 'dark');
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    const bootstrap = html.match(/<script data-theme-bootstrap>([\s\S]*?)<\/script>/);
    expect(bootstrap).not.toBeNull();
    new Function(bootstrap[1])();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
