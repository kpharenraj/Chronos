import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState
} from 'react';
import { ThemeProvider as MuiThemeProvider } from '@mui/material/styles';
import { useDispatch, useSelector } from 'react-redux';
import { updatePreferences } from '../features/auth/authSlice.js';
import { chronosThemes } from '../theme.js';

const themeModes = ['system', 'light', 'dark'];
const themeStorageKey = 'chronos:theme';
const ThemeModeContext = createContext(null);

function isThemeMode(value) {
  return themeModes.includes(value);
}

function readStoredThemeMode() {
  try {
    const stored = localStorage.getItem(themeStorageKey);
    return isThemeMode(stored) ? stored : 'system';
  } catch (error) {
    console.error('Could not read the Chronos theme preference', error);
    return 'system';
  }
}

function writeStoredThemeMode(mode) {
  try {
    localStorage.setItem(themeStorageKey, mode);
  } catch (error) {
    console.error('Could not save the Chronos theme preference locally', error);
  }
}

function getSystemTheme() {
  return typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function updateThemeDocument(mode, resolvedMode) {
  document.documentElement.dataset.theme = resolvedMode;
  document.documentElement.dataset.themeMode = mode;
  const lightMeta = document.querySelector('meta[name="theme-color"][data-theme-color="light"]');
  const darkMeta = document.querySelector('meta[name="theme-color"][data-theme-color="dark"]');
  if (lightMeta) lightMeta.media = resolvedMode === 'light' ? 'all' : 'not all';
  if (darkMeta) darkMeta.media = resolvedMode === 'dark' ? 'all' : 'not all';
}

export function useThemeMode() {
  const context = useContext(ThemeModeContext);
  if (!context) {
    throw new Error('useThemeMode must be used within ThemeModeProvider');
  }
  return context;
}

export default function ThemeModeProvider({ children }) {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth?.data);
  const [themeMode, setThemeModeState] = useState(readStoredThemeMode);
  const [systemTheme, setSystemTheme] = useState(getSystemTheme);
  const resolvedMode = themeMode === 'system' ? systemTheme : themeMode;

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return undefined;
    const updateSystemTheme = (event) => setSystemTheme(event.matches ? 'dark' : 'light');
    media.addEventListener?.('change', updateSystemTheme);
    if (!media.addEventListener) media.addListener?.(updateSystemTheme);
    return () => {
      media.removeEventListener?.('change', updateSystemTheme);
      if (!media.removeEventListener) media.removeListener?.(updateSystemTheme);
    };
  }, []);

  useEffect(() => {
    if (!user?._id) return;
    const savedMode = isThemeMode(user.themeMode) ? user.themeMode : 'system';
    setThemeModeState(savedMode);
    writeStoredThemeMode(savedMode);
  }, [user?._id, user?.themeMode]);

  useEffect(() => {
    writeStoredThemeMode(themeMode);
  }, [themeMode]);

  useLayoutEffect(() => {
    updateThemeDocument(themeMode, resolvedMode);
  }, [themeMode, resolvedMode]);

  const setThemeMode = useCallback(async (nextMode) => {
    if (!isThemeMode(nextMode) || nextMode === themeMode) return;
    const previousMode = themeMode;
    setThemeModeState(nextMode);
    writeStoredThemeMode(nextMode);
    if (!user?._id) return;
    try {
      await dispatch(updatePreferences({ themeMode: nextMode })).unwrap();
    } catch (error) {
      setThemeModeState(previousMode);
      writeStoredThemeMode(previousMode);
      throw error;
    }
  }, [dispatch, themeMode, user?._id]);

  const value = useMemo(() => ({
    themeMode,
    resolvedMode,
    setThemeMode
  }), [themeMode, resolvedMode, setThemeMode]);

  return (
    <ThemeModeContext.Provider value={value}>
      <MuiThemeProvider theme={chronosThemes[resolvedMode]}>
        {children}
      </MuiThemeProvider>
    </ThemeModeContext.Provider>
  );
}
