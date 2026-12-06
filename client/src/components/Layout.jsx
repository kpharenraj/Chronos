import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import ChecklistOutlinedIcon from '@mui/icons-material/ChecklistOutlined';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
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
import { logout } from '../features/auth/authSlice.js';
import DailyReviewDialog from './DailyReviewDialog.jsx';
import useBlockNotifications from '../hooks/useBlockNotifications.js';

const drawerWidth = 256;
const navigationItems = [
  { label: 'Today', path: '/', Icon: DashboardOutlinedIcon },
  { label: 'Timetable', path: '/timetable', Icon: CalendarMonthOutlinedIcon },
  { label: 'Todos', path: '/todos', Icon: ChecklistOutlinedIcon },
  { label: 'Goals', path: '/goals', Icon: FlagOutlinedIcon },
  { label: 'Reports', path: '/reports', Icon: AssessmentOutlinedIcon }
];

export default function Layout() {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.data);
  const {
    permission,
    requestPermission,
    currentNotification,
    dismissNotification
  } = useBlockNotifications();

  async function handleLogout() {
    await dispatch(logout());
    navigate('/login', { replace: true });
  }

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
        <Outlet context={{ permission, requestPermission }} />
      </Box>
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
    </Box>
  );
}
