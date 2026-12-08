import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Alert,
  Autocomplete,
  Button,
  Card,
  CardContent,
  CircularProgress,
  FormControlLabel,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery
} from '@mui/material';
import { useOutletContext } from 'react-router-dom';
import { updatePreferences, updateTimezone } from '../features/auth/authSlice.js';
import useNow from '../hooks/useNow.js';
import { getUserTimezone } from '../utils/userTimezone.js';
import useTimeFormat from '../hooks/useTimeFormat.js';
import { formatTime } from '../utils/timeFormat.js';
import { useThemeMode } from '../components/ThemeModeProvider.jsx';

function getTimezones() {
  const supported = typeof Intl.supportedValuesOf === 'function'
    ? Intl.supportedValuesOf('timeZone')
    : ['Asia/Kolkata', 'America/New_York', 'Europe/London', 'UTC'];
  return [...new Set([...supported, 'UTC'])].sort();
}

function getInstalledState() {
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches
    || window.navigator.standalone
  );
}

function getBrowserPermission() {
  if (!('Notification' in window)) return 'unsupported';
  return window.Notification.permission;
}

export default function Settings() {
  const isMobile = useMediaQuery('(max-width:599px)');
  const notificationContext = useOutletContext() || {};
  const dispatch = useDispatch();
  const savedTimezone = useSelector(getUserTimezone);
  const {
    timezoneSaving,
    timezoneError,
    preferencesSaving,
    preferencesError
  } = useSelector((state) => state.auth);
  const timeFormat = useTimeFormat();
  const { themeMode, setThemeMode } = useThemeMode();
  const notificationPermission = notificationContext.permission || getBrowserPermission();
  const notificationSupported = notificationContext.supported
    ?? notificationPermission !== 'unsupported';
  const pushSubscriptionStatus = notificationContext.pushStatus || 'unavailable';
  const pushSubscriptionLabel = {
    checking: 'Checking...',
    subscribed: 'Subscribed',
    unsubscribed: 'Unsubscribed',
    unavailable: 'Unavailable'
  }[pushSubscriptionStatus] || pushSubscriptionStatus;
  const pushError = notificationContext.pushError || '';
  const setPushEnabled = notificationContext.setPushEnabled;
  const requestPermission = notificationContext.requestPermission || (() => {});
  const sendTestNotification = notificationContext.sendTestNotification || (() => {});
  const [selectedTimezone, setSelectedTimezone] = useState(savedTimezone);
  const [isInstalled, setIsInstalled] = useState(getInstalledState);
  const [pushCapabilityStatus, setPushCapabilityStatus] = useState('Checking...');
  const timezones = useMemo(
    () => [...new Set([...getTimezones(), savedTimezone])].sort(),
    [savedTimezone]
  );
  const currentTime = useNow(selectedTimezone);

  useEffect(() => {
    setSelectedTimezone(savedTimezone);
  }, [savedTimezone]);

  useEffect(() => {
    let active = true;
    const updateInstalled = () => setIsInstalled(getInstalledState());
    const media = window.matchMedia?.('(display-mode: standalone)');
    window.addEventListener('appinstalled', updateInstalled);
    if (media?.addEventListener) {
      media.addEventListener('change', updateInstalled);
    } else {
      media?.addListener?.(updateInstalled);
    }

    async function readPushStatus() {
      if (!('serviceWorker' in navigator)) {
        if (active) setPushCapabilityStatus('Unavailable');
        return;
      }
      try {
        const registration = await navigator.serviceWorker.getRegistration()
          || await navigator.serviceWorker.ready;
        if (!registration?.pushManager) {
          if (active) setPushCapabilityStatus('Unavailable');
          return;
        }
        if (active) setPushCapabilityStatus('Available');
      } catch (error) {
        console.error('Could not read Chronos push notification status', error);
        if (active) setPushCapabilityStatus('Unavailable');
      }
    }

    void readPushStatus();
    return () => {
      active = false;
      window.removeEventListener('appinstalled', updateInstalled);
      if (media?.removeEventListener) {
        media.removeEventListener('change', updateInstalled);
      } else {
        media?.removeListener?.(updateInstalled);
      }
    };
  }, []);

  async function handleSave() {
    if (selectedTimezone === savedTimezone) return;
    try {
      await dispatch(updateTimezone(selectedTimezone)).unwrap();
    } catch {
      // The rejected thunk exposes its message in Redux.
    }
  }

  async function handleTimeFormatChange(_, nextFormat) {
    if (!nextFormat || nextFormat === timeFormat) return;
    try {
      await dispatch(updatePreferences({ timeFormat: nextFormat })).unwrap();
    } catch {
      // The rejected thunk exposes its message in Redux.
    }
  }

  async function handleThemeModeChange(_, nextMode) {
    if (!nextMode || nextMode === themeMode) return;
    try {
      await setThemeMode(nextMode);
    } catch {
      // The rejected preference update is displayed from Redux.
    }
  }

  return (
    <Stack spacing={3} sx={{ maxWidth: 720 }}>
      <div>
        <Typography variant="h4" component="h1" fontWeight={700}>Settings</Typography>
        <Typography color="text.secondary">
          Set the timezone Chronos uses for calendar dates and schedules.
        </Typography>
      </div>
      {timezoneError && <Alert severity="error">{timezoneError}</Alert>}
      {preferencesError && <Alert severity="error">{preferencesError}</Alert>}
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2.5}>
            <Autocomplete
              options={timezones}
              value={selectedTimezone}
              onChange={(_, value) => {
                if (value) setSelectedTimezone(value);
              }}
              getOptionLabel={(timezone) => timezone}
              renderOption={(props, timezone) => (
                <li {...props} key={timezone}>
                  <Stack direction="row" justifyContent="space-between" width="100%">
                    <span>{timezone}</span>
                    <Typography component="span" variant="body2" color="text.secondary">
                      {formatTime(currentTime.tz(timezone).format('HH:mm'), timeFormat)}
                    </Typography>
                  </Stack>
                </li>
              )}
              renderInput={(params) => (
                <TextField {...params} label="Timezone" placeholder="Search time zones" />
              )}
            />
            <Typography color="text.secondary">
              Current time in {selectedTimezone}:{' '}
              {formatTime(currentTime.format('HH:mm'), timeFormat)}
            </Typography>
            <Stack spacing={1}>
              <Typography variant="subtitle2">Clock format</Typography>
              <ToggleButtonGroup
                exclusive
                value={timeFormat}
                onChange={handleTimeFormatChange}
                aria-label="Clock format"
                orientation={isMobile ? 'vertical' : 'horizontal'}
                disabled={preferencesSaving}
                sx={{
                  width: isMobile ? '100%' : 'auto',
                  '& .MuiToggleButton-root': { justifyContent: 'flex-start' }
                }}
              >
                <ToggleButton value="12h">12-hour (AM/PM)</ToggleButton>
                <ToggleButton value="24h">24-hour</ToggleButton>
              </ToggleButtonGroup>
            </Stack>
            <Stack spacing={1}>
              <Typography variant="subtitle2">Appearance</Typography>
              <ToggleButtonGroup
                exclusive
                value={themeMode}
                onChange={handleThemeModeChange}
                aria-label="Theme mode"
                orientation={isMobile ? 'vertical' : 'horizontal'}
                disabled={preferencesSaving}
                sx={{
                  width: isMobile ? '100%' : 'auto',
                  '& .MuiToggleButton-root': { justifyContent: 'flex-start' }
                }}
              >
                <ToggleButton value="light">Light</ToggleButton>
                <ToggleButton value="dark">Dark</ToggleButton>
                <ToggleButton value="system">System</ToggleButton>
              </ToggleButtonGroup>
            </Stack>
            <Button
              variant="contained"
              onClick={handleSave}
              disabled={timezoneSaving || selectedTimezone === savedTimezone}
            >
              {timezoneSaving
                ? <CircularProgress size={20} color="inherit" />
                : 'Save timezone'}
            </Button>
          </Stack>
        </CardContent>
      </Card>
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h6">Notification status</Typography>
            <Typography>Permission: {notificationPermission}</Typography>
            <Typography>
              Browser support: {notificationSupported ? 'Supported' : 'Unsupported'}
            </Typography>
            <Typography>Installed as a PWA: {isInstalled ? 'Yes' : 'No'}</Typography>
            <Typography>Push API support: {pushCapabilityStatus}</Typography>
            <Typography>
              Background notifications: {pushSubscriptionLabel}
            </Typography>
            <FormControlLabel
              control={(
                <Switch
                  checked={pushSubscriptionStatus === 'subscribed'}
                  onChange={(_, enabled) => setPushEnabled?.(enabled)}
                  disabled={
                    !setPushEnabled
                    || ['checking', 'unavailable'].includes(pushSubscriptionStatus)
                  }
                />
              )}
              label="Enable background notifications"
            />
            {pushError && <Alert severity="error">{pushError}</Alert>}
            {notificationPermission === 'default' && (
              <Stack spacing={1} alignItems="flex-start">
                <Typography color="text.secondary">
                  Allow notifications to receive block reminders from your browser.
                </Typography>
                <Button variant="outlined" onClick={requestPermission}>
                  Enable notifications
                </Button>
              </Stack>
            )}
            {notificationPermission === 'denied' && (
              <Alert severity="warning">
                Notifications are blocked. Open Chronos in your browser&apos;s site
                settings and allow notifications; the app cannot prompt again.
              </Alert>
            )}
            {!notificationSupported && (
              <Alert severity="info">
                Browser notifications are unsupported here. In-app alerts and sounds
                will still be used.
              </Alert>
            )}
            <Typography variant="body2" color="text.secondary">
              On iPhone, Web Push works only after you add Chronos to the Home
              Screen (iOS 16.4 or later).
            </Typography>
            <Button
              variant="outlined"
              onClick={sendTestNotification}
              disabled={!notificationContext.sendTestNotification}
            >
              Send test notification
            </Button>
            <Typography variant="body2" color="text.secondary">
              Chronos notifications work while the app is open or running in the
              background of your browser. They can be delayed by your device&apos;s
              battery saver, and they do not arrive if the app or browser is fully
              closed (unless Push is enabled).
            </Typography>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
