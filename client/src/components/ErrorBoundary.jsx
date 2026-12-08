import { Component } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';

export default class ErrorBoundary extends Component {
  state = { hasError: false, error: null };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('ErrorBoundary caught an error:', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <Box
        sx={{
          minHeight: '100vh',
          '@supports (height: 100dvh)': { minHeight: '100dvh' },
          display: 'grid',
          placeItems: 'center',
          p: 3
        }}
      >
        <Stack spacing={2} alignItems="center" textAlign="center">
          <Typography variant="h4" component="h1">
            Chronos hit a snag
          </Typography>
          <Typography color="text.secondary">
            Something went wrong while loading the app. Please try again.
          </Typography>
          {import.meta.env.DEV && this.state.error && (
            <Typography
              component="pre"
              role="alert"
              color="error"
              sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
            >
              {this.state.error.message}
            </Typography>
          )}
          <Button variant="contained" onClick={() => window.location.reload()}>
            Reload Chronos
          </Button>
        </Stack>
      </Box>
    );
  }
}
