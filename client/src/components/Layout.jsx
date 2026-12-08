import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import ChecklistOutlinedIcon from '@mui/icons-material/ChecklistOutlined';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import MoreHorizOutlinedIcon from '@mui/icons-material/MoreHorizOutlined';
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
const primaryNavigationItems = [
  { label: 'Today', path: '/', Icon: DashboardOutlinedIcon },
  { label: 'Timetable', path: '/timetable', Icon: CalendarMonthOutlinedIcon },
  { label: 'Todos', path: '/todos', Icon: ChecklistOutlinedIcon },
  { label: 'Goals', path: '/goals', Icon: FlagOutlinedIcon }
];
const desktopNavigationItems = [
  ...primaryNavigationItems,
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
  const [moreOpen, setMoreOpen] = useState(false);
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
  const isMorePage = ['/reports', '/settings'].includes(location.pathname);
  const pageTitle = {
    '/': 'Today',
    '/timetable': 'Timetable',
    '/todos': 'Todos',
    '/goals': 'Goals',
    '/reports': 'Reports',
    '/settings': 'Settings'
  }[location.pathname] || 'Chronos';

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        '@supports (height: 100dvh)': { minHeight: '100dvh' }
      }}
    >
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
            {desktopNavigationItems.map(({ label, path, Icon }) => (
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
          <AppBar
            position="sticky"
            color="transparent"
            elevation={0}
            sx={{
              top: 0,
              pt: 'env(safe-area-inset-top)',
              zIndex: theme.zIndex.appBar
            }}
          >
            <Toolbar>
              <Typography variant="h6" component="div" fontWeight={700} noWrap>
                {pageTitle}
              </Typography>
              <Box sx={{ flexGrow: 1 }} />
            </Toolbar>
          </AppBar>
          <BottomNavigation
            component="nav"
            aria-label="Primary navigation"
            value={isMorePage ? 'more' : location.pathname}
            onChange={(_, path) => {
              if (path === 'more') {
                setMoreOpen(true);
              } else {
                navigate(path);
              }
            }}
            showLabels
            sx={{
              position: 'fixed',
              right: 0,
              bottom: 0,
              left: 0,
              zIndex: theme.zIndex.appBar,
              height: 'var(--bottom-nav-height)',
              boxSizing: 'content-box',
              pb: 'env(safe-area-inset-bottom)',
              borderTop: 1,
              borderColor: 'divider',
              bgcolor: 'background.paper',
              '& .MuiBottomNavigationAction-root': {
                flex: '1 1 20%',
                minWidth: 0,
                maxWidth: 'none',
                minHeight: 48,
                px: 0.25,
                py: 0.5,
                whiteSpace: 'nowrap'
              },
              '& .MuiBottomNavigationAction-label': {
                fontSize: { xs: '0.68rem', sm: '0.75rem' },
                whiteSpace: 'nowrap',
                overflow: 'visible'
              },
              '& .MuiSvgIcon-root': { fontSize: 24 }
            }}
          >
            {primaryNavigationItems.map(({ label, path, Icon }) => (
              <BottomNavigationAction
                key={path}
                label={label}
                value={path}
                icon={<Icon />}
              />
            ))}
            <BottomNavigationAction
              label="More"
              value="more"
              icon={<MoreHorizOutlinedIcon />}
            />
          </BottomNavigation>
          <Drawer
            anchor="bottom"
            open={moreOpen}
            onClose={() => setMoreOpen(false)}
            aria-label="More navigation"
            sx={{
              '& .MuiDrawer-paper': {
                borderRadius: '20px 20px 0 0',
                pb: 'calc(16px + env(safe-area-inset-bottom))'
              }
            }}
          >
            <Box sx={{ px: 2, pt: 2 }}>
              <Typography variant="h6" fontWeight={700} sx={{ px: 1, pb: 1 }}>
                More
              </Typography>
              <List disablePadding>
                <ListItemButton onClick={() => { setMoreOpen(false); navigate('/reports'); }}>
                  <ListItemIcon><AssessmentOutlinedIcon /></ListItemIcon>
                  <ListItemText primary="Reports" />
                </ListItemButton>
                <ListItemButton onClick={() => { setMoreOpen(false); navigate('/settings'); }}>
                  <ListItemIcon><SettingsOutlinedIcon /></ListItemIcon>
                  <ListItemText primary="Settings" />
                </ListItemButton>
                <ListItemButton onClick={handleThemeToggle}>
                  <ListItemIcon><ThemeToggleIcon /></ListItemIcon>
                  <ListItemText
                    primary={`Switch to ${resolvedMode === 'dark' ? 'light' : 'dark'} theme`}
                  />
                </ListItemButton>
                <ListItemButton onClick={handleLogout}>
                  <ListItemIcon><LogoutOutlinedIcon /></ListItemIcon>
                  <ListItemText primary="Logout" />
                </ListItemButton>
              </List>
            </Box>
          </Drawer>
        </>
      )}
      <Box
        component="main"
        sx={{
          flex: 1,
          minHeight: isDesktop ? '100vh' : 0,
          '@supports (height: 100dvh)': {
            minHeight: isDesktop ? '100dvh' : 0
          },
          ml: isDesktop ? `${drawerWidth}px` : 0,
          width: isDesktop ? `calc(100% - ${drawerWidth}px)` : '100%',
          boxSizing: 'border-box',
          overflowX: 'clip',
          p: { xs: 2.5, sm: 3, md: 4 },
          pb: 4
        }}
        style={{
          paddingBottom: isDesktop
            ? theme.spacing(4)
            : 'calc(var(--bottom-nav-height) + env(safe-area-inset-bottom) + 16px)'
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
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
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
        sx={{ '@media (max-width:599px)': { bottom: 'calc(var(--bottom-nav-height) + env(safe-area-inset-bottom) + 8px) !important' } }}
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
