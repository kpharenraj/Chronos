import { Component } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';

export default class ErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <Box
        sx={{
          minHeight: '100vh',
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
          <Button variant="contained" onClick={() => window.location.reload()}>
            Reload Chronos
          </Button>
        </Stack>
      </Box>
    );
  }
}
