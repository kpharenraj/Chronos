import { Router } from 'express';
import { body, query } from 'express-validator';
import { getReviews, upsertReview } from '../controllers/reviewController.js';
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
  getReviews
);
router.put(
  '/',
  [
    dateValidator(body, 'date'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('rating must be an integer from 1 to 5'),
    body('reflection').optional().isString().withMessage('reflection must be a string'),
    validateRequest
  ],
  upsertReview
);

export default router;
