import { useEffect, useState } from 'react';
import {
  Box,
  FormHelperText,
  FormLabel,
  MenuItem,
  Select,
  Stack,
  ToggleButton,
  ToggleButtonGroup
} from '@mui/material';
import { parse12h } from '../utils/timeFormat.js';

function getParts(value) {
  if (!value) {
    return { hour: '', minute: '00', ampm: 'AM' };
  }
  const [hourText, minute] = value.split(':');
  const hour24 = Number(hourText);
  return {
    hour: String(hour24 % 12 || 12),
    minute,
    ampm: hour24 < 12 ? 'AM' : 'PM'
  };
}

export default function TimeField({
  label,
  value,
  onChange,
  error = false,
  helperText = '',
  disabled = false,
  required = false
}) {
  const [parts, setParts] = useState(() => getParts(value));

  useEffect(() => {
    setParts(getParts(value));
  }, [value]);

  function updatePart(part, nextValue) {
    const updated = { ...parts, [part]: nextValue };
    setParts(updated);
    if (!updated.hour) {
      if (value) onChange('');
      return;
    }
    onChange(parse12h(updated.hour, updated.minute, updated.ampm));
  }

  return (
    <Box sx={{ width: '100%' }}>
      <FormLabel error={error} required={required} sx={{ mb: 0.75, display: 'block' }}>
        {label}
      </FormLabel>
      <Stack direction="row" spacing={0.5} alignItems="center" sx={{ minWidth: 0 }}>
        <Select
          value={parts.hour}
          displayEmpty
          size="small"
          disabled={disabled}
          inputProps={{ 'aria-label': `${label} hour` }}
          onChange={(event) => updatePart('hour', event.target.value)}
          sx={{ flex: '1 1 0', minWidth: 0 }}
        >
          <MenuItem value="">Hour</MenuItem>
          {Array.from({ length: 12 }, (_, index) => String(index + 1)).map((hour) => (
            <MenuItem key={hour} value={hour}>{hour}</MenuItem>
          ))}
        </Select>
        <span aria-hidden="true">:</span>
        <Select
          value={parts.minute}
          size="small"
          disabled={disabled}
          inputProps={{ 'aria-label': `${label} minute` }}
          onChange={(event) => updatePart('minute', event.target.value)}
          sx={{ flex: '1 1 0', minWidth: 0 }}
        >
          {Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, '0'))
            .map((minute) => (
              <MenuItem key={minute} value={minute}>{minute}</MenuItem>
            ))}
        </Select>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={parts.ampm}
          aria-label={`${label} AM/PM`}
          disabled={disabled}
          onChange={(_, ampm) => {
            if (ampm) updatePart('ampm', ampm);
          }}
        >
          <ToggleButton value="AM">AM</ToggleButton>
          <ToggleButton value="PM">PM</ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      {helperText && <FormHelperText error={error}>{helperText}</FormHelperText>}
    </Box>
  );
}
