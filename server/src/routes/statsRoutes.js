import { Router } from 'express';
import { query } from 'express-validator';
import { getStats } from '../controllers/statsController.js';
import authenticate from '../middleware/auth.js';
import validateRequest from '../middleware/validateRequest.js';

const router = Router();
const dateValidator = (field) => query(field)
  .optional()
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
    dateValidator('from'),
    dateValidator('to'),
    query('to').custom((to, { req }) => {
      if (
        typeof req.query.from === 'string'
        && typeof to === 'string'
        && to < req.query.from
      ) {
        throw new Error('to must be on or after from');
      }
      return true;
    }),
    validateRequest
  ],
  getStats
);

export default router;
