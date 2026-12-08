import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  CircularProgress,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup
} from '@mui/material';
import { downloadBlocksBackup } from '../utils/templateBackup.js';
import ResponsiveDialog from './ResponsiveDialog.jsx';

export default function TemplateLoaderDialog({
  open,
  templates,
  blocks,
  loading = false,
  saving = false,
  error = null,
  onClose,
  onApply,
  downloadBackup = downloadBlocksBackup
}) {
  const [template, setTemplate] = useState('');
  const [mode, setMode] = useState('append');
  const [backupReady, setBackupReady] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [backupError, setBackupError] = useState('');

  useEffect(() => {
    if (open) {
      setTemplate(templates[0]?.id || '');
      setMode('append');
      setBackupReady(false);
      setConfirmed(false);
      setBackupError('');
    }
  }, [open, templates]);

  function handleModeChange(_, nextMode) {
    if (!nextMode) return;
    setMode(nextMode);
    setConfirmed(false);
    setBackupReady(false);
    setBackupError('');
    if (nextMode === 'replace') {
      try {
        downloadBackup(blocks);
        setBackupReady(true);
      } catch (backupFailure) {
        setBackupError(backupFailure.message || 'Could not download the block backup');
      }
    }
  }

  function handleApply() {
    if (mode === 'replace' && (!backupReady || !confirmed)) return;
    onApply({
      template,
      mode,
      confirm: mode === 'replace' && confirmed
    });
  }

  return (
    <ResponsiveDialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>Load template</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          {backupError && <Alert severity="error">{backupError}</Alert>}
          <TextField
            select
            label="Template"
            value={template}
            onChange={(event) => setTemplate(event.target.value)}
            disabled={loading || templates.length === 0}
          >
            {templates.map((item) => (
              <MenuItem key={item.id} value={item.id}>
                {item.name} ({item.blockCount} blocks)
              </MenuItem>
            ))}
          </TextField>
          <ToggleButtonGroup
            exclusive
            value={mode}
            onChange={handleModeChange}
            aria-label="Template application mode"
            fullWidth
            disabled={loading || saving}
          >
            <ToggleButton value="append">Append</ToggleButton>
            <ToggleButton value="replace">Replace</ToggleButton>
          </ToggleButtonGroup>
          {mode === 'replace' && (
            <>
              <Alert severity="warning">
                This replaces your current blocks. A JSON backup is downloaded first.
                Existing logs and task sessions are kept.
              </Alert>
              {backupReady && (
                <FormControlLabel
                  control={(
                    <Checkbox
                      checked={confirmed}
                      onChange={(event) => setConfirmed(event.target.checked)}
                    />
                  )}
                  label="I downloaded a backup and want to replace my blocks"
                />
              )}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button
          variant="contained"
          onClick={handleApply}
          disabled={loading || saving || !template
            || (mode === 'replace' && (!backupReady || !confirmed))}
        >
          {saving ? <CircularProgress size={20} color="inherit" /> : 'Apply template'}
        </Button>
      </DialogActions>
    </ResponsiveDialog>
  );
}
