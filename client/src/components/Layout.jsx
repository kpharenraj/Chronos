import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import ChecklistOutlinedIcon from '@mui/icons-material/ChecklistOutlined';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import { useEffect, useState } from 'react';
import {
  AppBar,
  BottomNavigation,
  BottomNavigationAction,
  Box,
  Button,
  Drawer,
  Alert,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Snackbar,
  Tooltip,
  Toolbar,
  Typography,
  useMediaQuery
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useDispatch, useSelector } from 'react-redux';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { logout, updateTimezone } from '../features/auth/authSlice.js';
import DailyReviewDialog from './DailyReviewDialog.jsx';
import PomodoroTimer from './PomodoroTimer.jsx';
import useBlockNotifications from '../hooks/useBlockNotifications.js';
import usePushNotifications from '../hooks/usePushNotifications.js';
import { getUserTimezone } from '../utils/userTimezone.js';
import useNow from '../hooks/useNow.js';
import { minutesNow, todayStr, toMinutes, weekdayOf } from '../utils/time.js';
import { useThemeMode } from './ThemeModeProvider.jsx';

const drawerWidth = 256;
const navigationItems = [
  { label: 'Today', path: '/', Icon: DashboardOutlinedIcon },
  { label: 'Timetable', path: '/timetable', Icon: CalendarMonthOutlinedIcon },
  { label: 'Todos', path: '/todos', Icon: ChecklistOutlinedIcon },
  { label: 'Goals', path: '/goals', Icon: FlagOutlinedIcon },
  { label: 'Reports', path: '/reports', Icon: AssessmentOutlinedIcon },
  { label: 'Settings', path: '/settings', Icon: SettingsOutlinedIcon }
];

export default function Layout() {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.data);
  const timezone = useSelector(getUserTimezone);
  const now = useNow();
  const { items: blocks } = useSelector((state) => state.blocks);
  const today = todayStr(timezone, now);
  const weekday = weekdayOf(today);
  const currentMinutes = minutesNow(timezone, now);
  const { resolvedMode, setThemeMode } = useThemeMode();
  const currentBlock = blocks.find((block) => (
    block.daysOfWeek?.includes(weekday)
    && toMinutes(block.startTime) <= currentMinutes
    && currentMinutes < toMinutes(block.endTime)
  ));
  const showPomodoro = location.pathname === '/'
    && currentBlock?.type !== 'flexible'
    && currentBlock?.category === 'Study';
  const deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [showTimezoneBanner, setShowTimezoneBanner] = useState(false);
  const [timezoneBannerError, setTimezoneBannerError] = useState('');
  const [themePreferenceError, setThemePreferenceError] = useState('');
  const pushNotifications = usePushNotifications();
  const {
    permission,
    supported,
    requestPermission,
    sendTestNotification,
    currentNotification,
    dismissNotification
  } = useBlockNotifications({
    pushActive: pushNotifications.active,
    permissionOverride: pushNotifications.permission,
    requestPermission: pushNotifications.requestPermission
  });

  useEffect(() => {
    if (!deviceTimezone || deviceTimezone === timezone) {
      setShowTimezoneBanner(false);
      return;
    }

    const savedChoice = localStorage.getItem(`timezone-choice:${deviceTimezone}`);
    if (savedChoice === 'keep') {
      setShowTimezoneBanner(false);
    } else if (savedChoice === 'switch') {
      dispatch(updateTimezone(deviceTimezone));
    } else {
      setShowTimezoneBanner(true);
    }
  }, [deviceTimezone, dispatch, timezone]);

  function handleKeepTimezone() {
    localStorage.setItem(`timezone-choice:${deviceTimezone}`, 'keep');
    setShowTimezoneBanner(false);
    setTimezoneBannerError('');
  }

  async function handleSwitchTimezone() {
    setTimezoneBannerError('');
    try {
      await dispatch(updateTimezone(deviceTimezone)).unwrap();
      localStorage.setItem(`timezone-choice:${deviceTimezone}`, 'switch');
      setShowTimezoneBanner(false);
    } catch (error) {
      setTimezoneBannerError(error);
    }
  }

  async function handleLogout() {
    await dispatch(logout());
    navigate('/login', { replace: true });
  }

  async function handleThemeToggle() {
    const nextMode = resolvedMode === 'dark' ? 'light' : 'dark';
    setThemePreferenceError('');
    try {
      await setThemeMode(nextMode);
    } catch (error) {
      setThemePreferenceError(error?.message || 'Could not save appearance preference');
    }
  }

  const ThemeToggleIcon = resolvedMode === 'dark'
    ? LightModeOutlinedIcon
    : DarkModeOutlinedIcon;

  return (
    <Box sx={{ minHeight: '100vh' }}>
      {isDesktop ? (
        <Drawer
          variant="permanent"
          sx={{
            width: drawerWidth,
            flexShrink: 0,
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: drawerWidth,
              borderRight: 1,
              borderColor: 'divider',
              display: 'flex',
              flexDirection: 'column'
            }
          }}
        >
          <Toolbar>
            <Typography variant="h6" component="div" fontWeight={700}>
              Chronos
            </Typography>
            <Box sx={{ flexGrow: 1 }} />
            <Tooltip title={`Switch to ${resolvedMode === 'dark' ? 'light' : 'dark'} theme`}>
              <IconButton
                color="inherit"
                aria-label={`Switch to ${resolvedMode === 'dark' ? 'light' : 'dark'} theme`}
                onClick={handleThemeToggle}
              >
                <ThemeToggleIcon />
              </IconButton>
            </Tooltip>
          </Toolbar>
          <Box sx={{ px: 2.5, pb: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Signed in as
            </Typography>
            <Typography variant="subtitle1" fontWeight={600} noWrap>
              {user?.name || 'Account'}
            </Typography>
          </Box>
          <List sx={{ px: 1.5, py: 1 }}>
            {navigationItems.map(({ label, path, Icon }) => (
              <ListItemButton
                key={path}
                component={NavLink}
                to={path}
                end={path === '/'}
                sx={{
                  mb: 0.5,
                  borderRadius: 2,
                  '&.active': {
                    color: 'primary.main',
                    bgcolor: 'action.selected'
                  }
                }}
              >
                <ListItemIcon sx={{ minWidth: 42, color: 'inherit' }}>
                  <Icon />
                </ListItemIcon>
                <ListItemText primary={label} />
              </ListItemButton>
            ))}
          </List>
          <Box sx={{ mt: 'auto', p: 2 }}>
            <Button
              fullWidth
              startIcon={<LogoutOutlinedIcon />}
              onClick={handleLogout}
            >
              Logout
            </Button>
          </Box>
        </Drawer>
      ) : (
        <>
          <AppBar position="static" color="transparent" elevation={0}>
            <Toolbar>
              <Typography variant="h6" component="div" fontWeight={700}>
                Chronos
              </Typography>
              <Box sx={{ flexGrow: 1 }} />
              <Tooltip title={`Switch to ${resolvedMode === 'dark' ? 'light' : 'dark'} theme`}>
                <IconButton
                  color="inherit"
                  aria-label={`Switch to ${resolvedMode === 'dark' ? 'light' : 'dark'} theme`}
                  onClick={handleThemeToggle}
                >
                  <ThemeToggleIcon />
                </IconButton>
              </Tooltip>
              <Tooltip title="Logout">
                <IconButton
                  color="inherit"
                  aria-label="Logout"
                  onClick={handleLogout}
                >
                  <LogoutOutlinedIcon />
                </IconButton>
              </Tooltip>
            </Toolbar>
          </AppBar>
          <BottomNavigation
            value={location.pathname}
            onChange={(_, path) => navigate(path)}
            showLabels
            sx={{
              position: 'fixed',
              right: 0,
              bottom: 0,
              left: 0,
              zIndex: theme.zIndex.appBar,
              borderTop: 1,
              borderColor: 'divider',
              bgcolor: 'background.paper'
            }}
          >
            {navigationItems.map(({ label, path, Icon }) => (
              <BottomNavigationAction
                key={path}
                label={label}
                value={path}
                icon={<Icon />}
              />
            ))}
          </BottomNavigation>
        </>
      )}
      <Box
        component="main"
        sx={{
          minHeight: isDesktop ? '100vh' : 'calc(100vh - 56px)',
          ml: isDesktop ? `${drawerWidth}px` : 0,
          p: { xs: 2.5, sm: 3, md: 4 },
          pb: isDesktop ? 4 : 12
        }}
      >
        {showTimezoneBanner && (
          <Alert
            severity={timezoneBannerError ? 'error' : 'info'}
            onClose={handleKeepTimezone}
            action={(
              <>
                <Button color="inherit" size="small" onClick={handleSwitchTimezone}>
                  Switch
                </Button>
                <Button color="inherit" size="small" onClick={handleKeepTimezone}>
                  Keep
                </Button>
              </>
            )}
            sx={{ mb: 2 }}
          >
            {timezoneBannerError
              ? `Could not switch timezone: ${timezoneBannerError}`
              : `Your device is in ${deviceTimezone}. Switch Chronos to ${deviceTimezone}?`}
          </Alert>
        )}
        <Outlet context={{
          permission,
          supported,
          requestPermission,
          sendTestNotification,
          pushStatus: pushNotifications.status,
          pushError: pushNotifications.error,
          setPushEnabled: pushNotifications.setPushEnabled
        }} />
      </Box>
      <Snackbar
        open={Boolean(themePreferenceError)}
        autoHideDuration={6000}
        onClose={() => setThemePreferenceError('')}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          severity="error"
          variant="filled"
          onClose={() => setThemePreferenceError('')}
        >
          {themePreferenceError}
        </Alert>
      </Snackbar>
      <Snackbar
        key={currentNotification?.id}
        open={Boolean(currentNotification)}
        autoHideDuration={7000}
        onClose={dismissNotification}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity="info"
          variant="filled"
          onClose={dismissNotification}
        >
          {currentNotification?.message}
        </Alert>
      </Snackbar>
      <DailyReviewDialog />
      <PomodoroTimer
        isStudy={showPomodoro}
        portalTargetId="pomodoro-timer-slot"
      />
    </Box>
  );
}
