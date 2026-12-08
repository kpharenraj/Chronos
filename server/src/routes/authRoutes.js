import { Router } from 'express';
import { body } from 'express-validator';
import {
  getCurrentUser,
  login,
  register,
  updatePreferences,
  updateTimezone
} from '../controllers/authController.js';
import authenticate from '../middleware/auth.js';
import validateRequest from '../middleware/validateRequest.js';
import { isValidTimezone } from '../utils/dates.js';

const router = Router();

const emailValidator = () => body('email')
  .isString()
  .withMessage('Email must be a string')
  .bail()
  .trim()
  .isEmail()
  .withMessage('Please provide a valid email address');

const passwordValidator = () => body('password')
  .isString()
  .withMessage('Password must be a string')
  .bail()
  .isLength({ min: 6 })
  .withMessage('Password must be at least 6 characters');

const timezoneValidator = (optional = false) => {
  const validator = body('timezone');
  if (optional) validator.optional();
  return validator
    .isString()
    .withMessage('timezone must be a valid IANA timezone')
    .bail()
    .custom(isValidTimezone)
    .withMessage('timezone must be a valid IANA timezone');
};

router.post(
  '/register',
  [
    body('name')
      .isString()
      .withMessage('Name must be a string')
      .bail()
      .trim()
      .notEmpty()
      .withMessage('Name is required'),
    emailValidator(),
    passwordValidator(),
    timezoneValidator(true)
  ],
  register
);

router.post('/login', [
  emailValidator(),
  passwordValidator(),
  timezoneValidator(true)
], login);
router.get('/me', authenticate, getCurrentUser);
router.patch(
  '/timezone',
  authenticate,
  [timezoneValidator(), validateRequest],
  updateTimezone
);
router.patch(
  '/preferences',
  authenticate,
  [
    body('timeFormat')
      .optional()
      .isIn(['12h', '24h'])
      .withMessage('timeFormat must be 12h or 24h'),
    body('themeMode')
      .optional()
      .isIn(['system', 'light', 'dark'])
      .withMessage('themeMode must be system, light or dark'),
    body().custom((_, { req }) => (
      Object.hasOwn(req.body, 'timeFormat')
      || Object.hasOwn(req.body, 'themeMode')
    )).withMessage('At least one preference is required'),
    validateRequest
  ],
  updatePreferences
);

export default router;
