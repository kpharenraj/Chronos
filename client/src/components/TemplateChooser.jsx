import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  Alert,
  Button,
  Card,
  CardActions,
  CardContent,
  CircularProgress,
  Stack,
  Typography
} from '@mui/material';
import {
  applyTemplate,
  fetchBlocks,
  fetchTemplates
} from '../features/blocks/blocksSlice.js';

const cardDetails = {
  blank: 'Start with an empty weekly timetable.',
  student: 'Load weekday college blocks and a flexible evening task pool.'
};

export default function TemplateChooser({ onApplied }) {
  const dispatch = useDispatch();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    dispatch(fetchTemplates())
      .unwrap()
      .then((result) => {
        if (active) setTemplates(result);
      })
      .catch((requestError) => {
        if (active) setError(String(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dispatch]);

  async function handleApply(id) {
    setApplying(id);
    setError('');
    try {
      await dispatch(applyTemplate({
        template: id,
        mode: 'replace',
        confirm: true
      })).unwrap();
      await dispatch(fetchBlocks()).unwrap();
      onApplied?.();
    } catch (requestError) {
      setError(String(requestError));
    } finally {
      setApplying('');
    }
  }

  return (
    <Stack spacing={2}>
      <Stack spacing={0.5}>
        <Typography variant="h5" component="h2">Choose a timetable template</Typography>
        <Typography color="text.secondary">
          You can edit or replace these blocks later.
        </Typography>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {loading ? (
        <CircularProgress aria-label="Loading templates" />
      ) : (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          {templates.map((template) => (
            <Card key={template.id} variant="outlined" sx={{ flex: 1 }}>
              <CardContent>
                <Typography variant="h6">
                  {template.id === 'student' ? 'Student routine' : template.name}
                </Typography>
                <Typography color="text.secondary">
                  {cardDetails[template.id] || `${template.blockCount} blocks`}
                </Typography>
              </CardContent>
              <CardActions>
                <Button
                  onClick={() => handleApply(template.id)}
                  disabled={Boolean(applying)}
                >
                  {applying === template.id ? 'Loading...' : `Use ${template.name}`}
                </Button>
              </CardActions>
            </Card>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
