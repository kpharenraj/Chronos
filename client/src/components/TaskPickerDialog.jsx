import { useState } from 'react';
import {
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography
} from '@mui/material';
import ResponsiveDialog from './ResponsiveDialog.jsx';

export default function TaskPickerDialog({
  open,
  blockTitle,
  tasks,
  busy = false,
  onChoose,
  onSkip
}) {
  const [skipTask, setSkipTask] = useState(null);
  const [reason, setReason] = useState('');

  function chooseTask(task) {
    setSkipTask(null);
    setReason('');
    onChoose(task);
  }

  function beginSkip(task) {
    setSkipTask(task);
    setReason('');
  }

  function cancelSkip() {
    setSkipTask(null);
    setReason('');
  }

  function submitSkip() {
    if (!skipTask || !reason.trim() || busy) return;
    onSkip(skipTask, reason.trim());
    setSkipTask(null);
    setReason('');
  }

  return (
    <ResponsiveDialog
      open={open}
      onClose={() => {}}
      disableEscapeKeyDown
      fullWidth
      maxWidth="sm"
      aria-labelledby="task-picker-title"
    >
      <DialogTitle id="task-picker-title">
        Pick a task for {blockTitle}
      </DialogTitle>
      <DialogContent>
        {skipTask ? (
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Typography>
              Why are you skipping &quot;{skipTask.title}&quot;?
            </Typography>
            <TextField
              autoFocus
              label="Reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              multiline
              minRows={2}
              fullWidth
            />
          </Stack>
        ) : (
          <Stack spacing={1} sx={{ pt: 1, minWidth: 0 }}>
            {tasks.map((task) => (
              <Stack
                key={task._id || task.id || task.title}
                direction={{ xs: 'column', sm: 'row' }}
                alignItems={{ xs: 'stretch', sm: 'center' }}
                justifyContent="space-between"
                spacing={1}
              >
                <Typography sx={{ overflowWrap: 'anywhere' }}>
                  {task.title} · {task.minutes} min
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                  <Button
                    fullWidth
                    variant="contained"
                    disabled={busy}
                    onClick={() => chooseTask(task)}
                  >
                    Start {task.title}
                  </Button>
                  <Button fullWidth disabled={busy} onClick={() => beginSkip(task)}>
                    Skip a task
                  </Button>
                </Stack>
              </Stack>
            ))}
          </Stack>
        )}
      </DialogContent>
      {skipTask && (
        <DialogActions>
          <Button onClick={cancelSkip} disabled={busy}>Back</Button>
          <Button
            variant="contained"
            color="warning"
            onClick={submitSkip}
            disabled={busy || !reason.trim()}
          >
            Record skip
          </Button>
        </DialogActions>
      )}
    </ResponsiveDialog>
  );
}
