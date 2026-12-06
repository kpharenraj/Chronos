import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import ChecklistOutlinedIcon from '@mui/icons-material/ChecklistOutlined';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import {
  AppBar,
  BottomNavigation,
  BottomNavigationAction,
  Box,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  useMediaQuery
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';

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
              borderColor: 'divider'
            }
          }}
        >
          <Toolbar>
            <Typography variant="h6" component="div" fontWeight={700}>
              Chronos
            </Typography>
          </Toolbar>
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
        </Drawer>
      ) : (
        <>
          <AppBar position="static" color="transparent" elevation={0}>
            <Toolbar>
              <Typography variant="h6" component="div" fontWeight={700}>
                Chronos
              </Typography>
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
        <Outlet />
      </Box>
    </Box>
  );
}
