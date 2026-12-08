import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  Link,
  Paper,
  Stack,
  TextField,
  Typography
} from '@mui/material';
import { register } from '../features/auth/authSlice.js';

function validateFields({ name, email, password, confirmPassword }) {
  const errors = {};
  if (!name.trim()) {
    errors.name = 'Name is required';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid email address';
  }
  if (password.length < 6) {
    errors.password = 'Password must be at least 6 characters';
  }
  if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match';
  }
  return errors;
}

export default function RegisterPage() {
  const [fields, setFields] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, error } = useSelector((state) => state.auth);

  function handleChange(field) {
    return (event) => {
      const updatedFields = { ...fields, [field]: event.target.value };
      setFields(updatedFields);
      if (submitted) {
        setFieldErrors(validateFields(updatedFields));
      }
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitted(true);
    const errors = validateFields(fields);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    try {
      await dispatch(register({
        name: fields.name.trim(),
        email: fields.email,
        password: fields.password,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
      })).unwrap();
      navigate('/', { replace: true });
    } catch {
      // The rejected thunk stores the API message in Redux for the alert.
    }
  }

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 4, sm: 7 } }}>
      <Paper elevation={2} sx={{ p: { xs: 3, sm: 5 } }}>
        <Stack component="form" spacing={2.25} onSubmit={handleSubmit} noValidate>
          <Box>
            <Typography variant="h4" component="h1" fontWeight={700} gutterBottom>
              Create your account
            </Typography>
            <Typography color="text.secondary">
              Get started with Chronos.
            </Typography>
          </Box>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="Name"
            autoComplete="name"
            value={fields.name}
            onChange={handleChange('name')}
            error={Boolean(fieldErrors.name)}
            helperText={fieldErrors.name || ' '}
            fullWidth
          />
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            value={fields.email}
            onChange={handleChange('email')}
            error={Boolean(fieldErrors.email)}
            helperText={fieldErrors.email || ' '}
            fullWidth
          />
          <TextField
            label="Password"
            type="password"
            autoComplete="new-password"
            value={fields.password}
            onChange={handleChange('password')}
            error={Boolean(fieldErrors.password)}
            helperText={fieldErrors.password || ' '}
            fullWidth
          />
          <TextField
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            value={fields.confirmPassword}
            onChange={handleChange('confirmPassword')}
            error={Boolean(fieldErrors.confirmPassword)}
            helperText={fieldErrors.confirmPassword || ' '}
            fullWidth
          />
          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={loading}
            fullWidth
          >
            {loading ? <CircularProgress size={22} color="inherit" /> : 'Register'}
          </Button>
          <Typography variant="body2" textAlign="center">
            Have an account?{' '}
            <Link component={RouterLink} to="/login" underline="hover">
              Login
            </Link>
          </Typography>
        </Stack>
      </Paper>
    </Container>
  );
}
