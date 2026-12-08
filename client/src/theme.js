import { createTheme } from '@mui/material/styles';

const common = {
  shape: {
    borderRadius: 16
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif'
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundColor: 'transparent',
          color: 'var(--text-primary)'
        }
      }
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          color: 'var(--text-primary)',
          backgroundColor: 'var(--glass-panel)',
          backgroundImage: 'none',
          border: '1px solid var(--glass-border)',
          boxShadow: 'var(--glass-shadow)',
          WebkitBackdropFilter: 'blur(16px) saturate(140%)',
          backdropFilter: 'blur(16px) saturate(140%)'
        }
      }
    },
    MuiCard: {
      styleOverrides: {
        root: {
          backgroundColor: 'var(--glass-panel)',
          borderColor: 'var(--glass-border)'
        }
      }
    },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          backgroundColor: 'var(--glass-panel-overlay)',
          borderColor: 'var(--glass-border)'
        }
      }
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          color: 'var(--text-primary)',
          backgroundColor: 'var(--glass-panel)',
          backgroundImage: 'none',
          borderBottom: '1px solid var(--glass-border)',
          boxShadow: 'var(--glass-shadow)',
          WebkitBackdropFilter: 'blur(16px) saturate(140%)',
          backdropFilter: 'blur(16px) saturate(140%)'
        }
      }
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          backgroundColor: 'var(--glass-panel-overlay)',
          borderColor: 'var(--glass-border)'
        }
      }
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          backgroundColor: 'var(--glass-panel-overlay)'
        }
      }
    },
    MuiPopover: {
      styleOverrides: {
        paper: {
          backgroundColor: 'var(--glass-panel-overlay)'
        }
      }
    },
    MuiTabs: {
      styleOverrides: {
        root: { color: 'var(--text-primary)' },
        indicator: { backgroundColor: 'var(--primary-light)' }
      }
    },
    MuiBottomNavigation: {
      styleOverrides: {
        root: {
          color: 'var(--text-primary)',
          backgroundColor: 'var(--glass-panel-overlay)',
          borderColor: 'var(--glass-border)',
          WebkitBackdropFilter: 'blur(16px) saturate(140%)',
          backdropFilter: 'blur(16px) saturate(140%)'
        }
      }
    },
    MuiTextField: {
      styleOverrides: {
        root: {
          '& .MuiOutlinedInput-root': {
            color: 'var(--text-primary)',
            backgroundColor: 'var(--glass-input)',
            '& fieldset': { borderColor: 'var(--glass-border)' },
            '&:hover fieldset': { borderColor: 'var(--text-secondary)' },
            '&.Mui-focused fieldset': {
              borderColor: 'var(--focus-ring)',
              borderWidth: 2
            }
          },
          MuiInputBase: {
            styleOverrides: {
              input: { fontSize: 16 }
            }
          },
          MuiButton: {
            styleOverrides: {
              root: { touchAction: 'manipulation' }
            }
          },
          '& .MuiInputLabel-root': { color: 'var(--text-secondary)' },
          '& .MuiInputLabel-root.Mui-focused': { color: 'var(--focus-ring)' }
        }
      }
    },
    MuiSelect: {
      styleOverrides: {
        select: { color: 'var(--text-primary)' },
        icon: { color: 'var(--text-secondary)' }
      }
    },
    MuiChip: {
      styleOverrides: {
        root: {
          color: 'var(--text-primary)',
          backgroundColor: 'var(--glass-input)',
          borderColor: 'var(--glass-border)'
        },
        colorPrimary: {
          color: 'var(--text-primary)',
          backgroundColor: 'var(--glass-panel-overlay)',
          border: '1px solid var(--primary-light)'
        },
        colorSuccess: {
          color: 'var(--text-primary)',
          backgroundColor: 'var(--glass-panel-overlay)',
          border: '1px solid var(--success)'
        },
        colorError: {
          color: 'var(--text-primary)',
          backgroundColor: 'var(--glass-panel-overlay)',
          border: '1px solid var(--error)'
        },
        colorWarning: {
          color: 'var(--text-primary)',
          backgroundColor: 'var(--glass-panel-overlay)',
          border: '1px solid var(--warning)'
        }
      }
    },
    MuiSnackbar: {
      styleOverrides: {
        root: { color: 'var(--text-primary)' }
      }
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          color: 'var(--text-primary)',
          backgroundColor: 'var(--glass-panel-overlay)',
          border: '1px solid var(--glass-border)',
          WebkitBackdropFilter: 'blur(16px) saturate(140%)',
          backdropFilter: 'blur(16px) saturate(140%)'
        },
        icon: { color: 'var(--primary-light)' }
      }
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          color: 'var(--text-primary)',
          backgroundColor: 'var(--glass-panel-overlay)',
          border: '1px solid var(--glass-border)',
          boxShadow: 'var(--glass-shadow)',
          fontSize: '0.8rem',
          WebkitBackdropFilter: 'blur(16px) saturate(140%)',
          backdropFilter: 'blur(16px) saturate(140%)'
        },
        arrow: { color: 'var(--glass-panel-overlay)' }
      }
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: {
          backgroundColor: 'var(--action-selected)',
          borderRadius: 999
        },
        bar: { backgroundColor: 'var(--primary-light)', borderRadius: 999 }
      }
    },
    MuiSkeleton: {
      styleOverrides: {
        root: {
          backgroundColor: 'var(--action-selected)',
          '&::after': {
            background: 'linear-gradient(90deg, transparent, var(--glass-border), transparent)'
          }
        }
      }
    },
    MuiButtonBase: {
      styleOverrides: {
        root: {
          '&.Mui-focusVisible': {
            outline: '3px solid var(--focus-ring)',
            outlineOffset: 2
          }
        }
      }
    }
  }
};

function readCssToken(mode, name, fallback) {
  if (typeof document === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return fallback;
  }
  const root = document.documentElement;
  const previousMode = root.dataset.theme;
  root.dataset.theme = mode;
  const value = window.getComputedStyle(root).getPropertyValue(name).trim();
  if (previousMode === undefined) delete root.dataset.theme;
  else root.dataset.theme = previousMode;
  return value || fallback;
}

function paletteTokens(mode) {
  const token = (name, fallback) => readCssToken(mode, name, fallback);
  return {
    primary: {
      main: token('--primary', '#1E40AF'),
      light: token('--primary-light', '#3B82F6'),
      dark: token('--primary-dark', '#1E3A8A'),
      contrastText: token('--primary-contrast', '#FFFFFF')
    },
    secondary: {
      main: token('--secondary', mode === 'dark' ? '#06B6D4' : '#0E7490'),
      light: token('--secondary-light', mode === 'dark' ? '#67E8F9' : '#06B6D4'),
      dark: token('--secondary-dark', mode === 'dark' ? '#0E7490' : '#164E63'),
      contrastText: token('--secondary-contrast', mode === 'dark' ? '#111111' : '#FFFFFF')
    },
    success: {
      main: token('--success', mode === 'dark' ? '#16A34A' : '#15803D'),
      light: token('--success-light', '#4ADE80'),
      dark: token('--success-dark', '#166534'),
      contrastText: '#FFFFFF'
    },
    error: {
      main: token('--error', mode === 'dark' ? '#DC2626' : '#B91C1C'),
      light: token('--error-light', '#F87171'),
      dark: token('--error-dark', '#7F1D1D'),
      contrastText: '#FFFFFF'
    },
    warning: {
      main: token('--warning', mode === 'dark' ? '#F59E0B' : '#92400E'),
      light: token('--warning-light', '#FCD34D'),
      dark: token('--warning-dark', mode === 'dark' ? '#92400E' : '#78350F'),
      contrastText: '#111111'
    },
    info: {
      main: token('--info', mode === 'dark' ? '#06B6D4' : '#0E7490'),
      light: token('--info-light', '#67E8F9'),
      dark: token('--info-dark', '#155E75'),
      contrastText: '#111111'
    },
    background: {
      default: token('--page-base', mode === 'dark' ? '#0B1020' : '#F8FAFF'),
      paper: token(
        '--glass-panel',
        mode === 'dark' ? 'rgba(20, 20, 24, 0.55)' : 'rgba(255, 255, 255, 0.55)'
      )
    },
    text: {
      primary: token('--text-primary', mode === 'dark' ? '#F8FAFC' : '#111827'),
      secondary: token('--text-secondary', mode === 'dark' ? '#CBD5E1' : '#374151'),
      disabled: token('--text-disabled', mode === 'dark' ? '#94A3B8' : '#64748B')
    },
    divider: token(
      '--divider',
      mode === 'dark' ? 'rgba(255,255,255,0.16)' : 'rgba(31,41,55,0.16)'
    ),
    action: {
      hover: token(
        '--action-hover',
        mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(30,64,175,0.07)'
      ),
      selected: token(
        '--action-selected',
        mode === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(30,64,175,0.12)'
      ),
      disabled: token('--text-disabled', mode === 'dark' ? '#94A3B8' : '#64748B'),
      disabledBackground: token(
        '--action-hover',
        mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(30,64,175,0.07)'
      )
    }
  };
}

export function createChronosTheme(mode) {
  return createTheme({
    ...common,
    palette: { mode, ...paletteTokens(mode) }
  });
}

export const chronosThemes = {
  light: createChronosTheme('light'),
  dark: createChronosTheme('dark')
};
