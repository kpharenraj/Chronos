import { useEffect, useState } from 'react';
import { Alert, Snackbar } from '@mui/material';

const apiStatusEvent = 'chronos:api-status';

export default function ApiStatusBanner() {
  const [status, setStatus] = useState(null);

  useEffect(() => {
    function handleApiStatus(event) {
      setStatus(event.detail?.status === 'recovered' ? null : event.detail?.status);
    }
    window.addEventListener(apiStatusEvent, handleApiStatus);
    return () => window.removeEventListener(apiStatusEvent, handleApiStatus);
  }, []);

  if (!status) {
    return null;
  }

  const retrying = status === 'retrying';
  return (
    <Snackbar
      open
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      sx={{ zIndex: (theme) => theme.zIndex.tooltip }}
    >
      <Alert severity={retrying ? 'info' : 'warning'} variant="filled">
        {retrying
          ? 'Server is waking up, retrying...'
          : "Can't reach the server. Please try again shortly."}
      </Alert>
    </Snackbar>
  );
}
