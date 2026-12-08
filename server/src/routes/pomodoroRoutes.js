import { Router } from 'express';
import { body } from 'express-validator';
import {
  createPomodoroSession,
  getPomodoroCounts
} from '../controllers/pomodoroController.js';
import authenticate from '../middleware/auth.js';
import validateRequest from '../middleware/validateRequest.js';

const router = Router();

router.get('/', authenticate, getPomodoroCounts);
router.post(
  '/',
  authenticate,
  [
    body('cycleId')
      .isString()
      .withMessage('cycleId is required')
      .bail()
      .trim()
      .notEmpty()
      .withMessage('cycleId is required')
      .bail()
      .isLength({ max: 120 })
      .withMessage('cycleId must be at most 120 characters'),
    body('startedAt')
      .isString()
      .withMessage('startedAt must be a valid ISO timestamp')
      .bail()
      .isISO8601({ strict: true, strictSeparator: true })
      .bail()
      .custom((value) => Number.isFinite(Date.parse(value)) && value.includes('T'))
      .withMessage('startedAt must be a valid ISO timestamp'),
    body('endedAt')
      .isString()
      .withMessage('endedAt must be a valid ISO timestamp')
      .bail()
      .isISO8601({ strict: true, strictSeparator: true })
      .bail()
      .custom((value) => Number.isFinite(Date.parse(value)) && value.includes('T'))
      .withMessage('endedAt must be a valid ISO timestamp'),
    body('minutes')
      .isInt({ min: 1, max: 120 })
      .withMessage('minutes must be an integer from 1 to 120'),
    validateRequest
  ],
  createPomodoroSession
);

export default router;
