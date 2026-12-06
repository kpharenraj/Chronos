import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Rating,
  Snackbar,
  Stack,
  TextField,
  Typography
} from '@mui/material';
import api from '../api/axios.js';
import useNow from '../hooks/useNow.js';

function getErrorMessage(error) {
  return error.response?.data?.message || error.message || 'Request failed';
}

export default function DailyReviewDialog() {
  const now = useNow();
  const today = now.format('YYYY-MM-DD');
  const afterTen = now.hour() >= 22;
  const checkedDateRef = useRef(null);
  const dismissedDateRef = useRef(null);
  const savedDateRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [reflection, setReflection] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (
      !afterTen
      || checkedDateRef.current === today
      || dismissedDateRef.current === today
      || savedDateRef.current === today
    ) {
      return undefined;
    }

    checkedDateRef.current = today;
    async function checkForReview() {
      try {
        const response = await api.get('/reviews', {
          params: { from: today, to: today }
        });
        if (!Array.isArray(response.data)) {
          throw new Error('Unexpected reviews response');
        }
        if (response.data.length === 0) {
          setOpen(true);
        }
        if (response.data.length > 0) {
          savedDateRef.current = today;
        }
      } catch (error) {
        setErrorMessage(getErrorMessage(error));
      }
    }

    checkForReview();
    return undefined;
  }, [afterTen, today]);

  function handleLater() {
    dismissedDateRef.current = today;
    setOpen(false);
  }

  async function handleSave() {
    if (!rating) {
      return;
    }
    setSaving(true);
    try {
      await api.put('/reviews', { date: today, rating, reflection });
      savedDateRef.current = today;
      setOpen(false);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onClose={handleLater}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Daily review</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} alignItems="flex-start" sx={{ pt: 1 }}>
            <Typography color="text.secondary">
              How did today go?
            </Typography>
            <Rating
              name="daily-review-rating"
              value={rating}
              precision={1}
              onChange={(_, value) => setRating(value || 0)}
              getLabelText={(value) => `${value} out of 5`}
            />
            <TextField
              fullWidth
              label="Reflection"
              placeholder="One thing you learned or did well"
              value={reflection}
              onChange={(event) => setReflection(event.target.value)}
              inputProps={{ maxLength: 240 }}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={handleLater} disabled={saving}>Later</Button>
          <Button
            variant="contained"
            onClick={handleSave}
            disabled={!rating || saving}
          >
            Save review
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar
        open={Boolean(errorMessage)}
        autoHideDuration={6000}
        onClose={() => setErrorMessage('')}
      >
        <Alert
          severity="error"
          variant="filled"
          onClose={() => setErrorMessage('')}
        >
          {errorMessage}
        </Alert>
      </Snackbar>
    </>
  );
}
