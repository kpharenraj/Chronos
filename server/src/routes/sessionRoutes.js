import { Router } from 'express';
import { body, param, query } from 'express-validator';
import {
  completeSession,
  getSessions,
  pauseSession,
  resumeSession,
  skipSession,
  startSession
} from '../controllers/sessionController.js';
import authenticate from '../middleware/auth.js';
import validateRequest from '../middleware/validateRequest.js';

const router = Router();
router.use((req, res, next) => {
  res.set('X-Server-Now', new Date().toISOString());
  next();
});
const idValidator = (location, field) => location(field)
  .isMongoId()
  .withMessage(`${field} must be a valid MongoDB ObjectId`);
const dateValidator = (location, field) => location(field)
  .optional()
  .isString()
  .withMessage(`${field} must be a date in YYYY-MM-DD format`)
  .bail()
  .matches(/^\d{4}-\d{2}-\d{2}$/)
  .withMessage(`${field} must be a date in YYYY-MM-DD format`)
  .bail()
  .isISO8601({ strict: true, strictSeparator: true })
  .withMessage(`${field} must be a valid date in YYYY-MM-DD format`);

router.use(authenticate);
router.get(
  '/',
  [
    dateValidator(query, 'from'),
    dateValidator(query, 'to'),
    query('block').optional().isMongoId()
      .withMessage('block must be a valid MongoDB ObjectId'),
    validateRequest
  ],
  getSessions
);
router.post(
  '/start',
  [
    body('date').isString().withMessage('date must be a valid YYYY-MM-DD date')
      .bail().matches(/^\d{4}-\d{2}-\d{2}$/)
      .bail().isISO8601({ strict: true, strictSeparator: true })
      .withMessage('date must be a valid YYYY-MM-DD date'),
    idValidator(body, 'block'),
    idValidator(body, 'taskId'),
    validateRequest
  ],
  startSession
);
router.post('/:id/pause', [idValidator(param, 'id'), validateRequest], pauseSession);
router.post('/:id/resume', [idValidator(param, 'id'), validateRequest], resumeSession);
router.post('/:id/complete', [idValidator(param, 'id'), validateRequest], completeSession);
router.post(
  '/:id/skip',
  [
    idValidator(param, 'id'),
    body('reason').isString().withMessage('reason is required')
      .bail().trim().notEmpty().withMessage('reason is required'),
    validateRequest
  ],
  skipSession
);

export default router;
