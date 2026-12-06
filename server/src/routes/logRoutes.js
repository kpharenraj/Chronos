import { Router } from 'express';
import { body, query } from 'express-validator';
import { getLogs, upsertLog } from '../controllers/logController.js';
import authenticate from '../middleware/auth.js';
import validateRequest from '../middleware/validateRequest.js';

const router = Router();
const dateValidator = (location, field) => location(field)
  .isString()
  .withMessage(`${field} must be a date in YYYY-MM-DD format`)
  .bail()
  .matches(/^\d{4}-\d{2}-\d{2}$/)
  .bail()
  .isISO8601({ strict: true, strictSeparator: true })
  .withMessage(`${field} must be a valid date in YYYY-MM-DD format`);

router.use(authenticate);

router.get(
  '/',
  [
    dateValidator(query, 'from'),
    dateValidator(query, 'to'),
    query('to').custom((to, { req }) => {
      if (typeof req.query.from === 'string' && to < req.query.from) {
        throw new Error('to must be on or after from');
      }
      return true;
    }),
    validateRequest
  ],
  getLogs
);
router.put(
  '/',
  [
    dateValidator(body, 'date'),
    body('block').isMongoId().withMessage('block must be a valid MongoDB ObjectId'),
    body('status').isIn(['done', 'skipped', 'pending'])
      .withMessage('status must be done, skipped, or pending'),
    body('note').optional().isString().withMessage('note must be a string'),
    validateRequest
  ],
  upsertLog
);

export default router;
