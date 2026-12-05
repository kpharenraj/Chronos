import { Router } from 'express';
import { body } from 'express-validator';
import { getCurrentUser, login, register } from '../controllers/authController.js';
import authenticate from '../middleware/auth.js';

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
    passwordValidator()
  ],
  register
);

router.post('/login', [emailValidator(), passwordValidator()], login);
router.get('/me', authenticate, getCurrentUser);

export default router;
