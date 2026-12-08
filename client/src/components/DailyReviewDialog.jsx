import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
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
import { getUserTimezone } from '../utils/userTimezone.js';
import { minutesNow, todayStr } from '../utils/time.js';
import { useSelector } from 'react-redux';
import ResponsiveDialog from './ResponsiveDialog.jsx';

function getErrorMessage(error) {
  return error.response?.data?.message || error.message || 'Request failed';
}

export default function DailyReviewDialog() {
  const timezone = useSelector(getUserTimezone);
  const now = useNow();
  const today = todayStr(timezone, now);
  const dateKey = `${timezone}:${today}`;
  const afterTen = minutesNow(timezone, now) >= 22 * 60;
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
      || checkedDateRef.current === dateKey
      || dismissedDateRef.current === dateKey
      || savedDateRef.current === dateKey
    ) {
      return undefined;
    }

    checkedDateRef.current = dateKey;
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
          savedDateRef.current = dateKey;
        }
      } catch (error) {
        setErrorMessage(getErrorMessage(error));
      }
    }

    checkForReview();
    return undefined;
  }, [afterTen, dateKey, today]);

  function handleLater() {
    dismissedDateRef.current = dateKey;
    setOpen(false);
  }

  async function handleSave() {
    if (!rating) {
      return;
    }
    setSaving(true);
    try {
      await api.put('/reviews', { date: today, rating, reflection });
      savedDateRef.current = dateKey;
      setOpen(false);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <ResponsiveDialog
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
      </ResponsiveDialog>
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
