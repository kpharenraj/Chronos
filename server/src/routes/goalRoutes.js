import { Router } from 'express';
import { body, param } from 'express-validator';
import {
  createGoal,
  deleteGoal,
  getGoals,
  updateGoal,
  updateGoalProgress
} from '../controllers/goalController.js';
import authenticate from '../middleware/auth.js';
import validateRequest from '../middleware/validateRequest.js';
import { isValidDateStr } from '../utils/dates.js';

const router = Router();
const idValidator = param('id').isMongoId().withMessage('id must be a valid MongoDB ObjectId');
const deadlineValidator = () => body('deadline')
  .optional({ nullable: true })
  .isString()
  .withMessage('deadline must be a YYYY-MM-DD date')
  .bail()
  .custom(isValidDateStr)
  .withMessage('deadline must be a valid YYYY-MM-DD date');

router.use(authenticate);

router.get('/', getGoals);
router.post(
  '/',
  [
    body('title').isString().withMessage('title must be a string').bail().trim().notEmpty()
      .withMessage('title is required'),
    body('type').optional().isIn(['daily', 'weekly', 'monthly'])
      .withMessage('type must be daily, weekly, or monthly'),
    body('target').isInt({ min: 1 }).withMessage('target must be an integer greater than 0'),
    body('progress').optional().isInt({ min: 0 }).withMessage('progress must be 0 or greater'),
    body('unit').optional().isString().withMessage('unit must be a string'),
    deadlineValidator(),
    validateRequest
  ],
  createGoal
);
router.put(
  '/:id',
  [
    idValidator,
    body('title').optional().isString().withMessage('title must be a string')
      .bail().trim().notEmpty().withMessage('title cannot be empty'),
    body('type').optional().isIn(['daily', 'weekly', 'monthly'])
      .withMessage('type must be daily, weekly, or monthly'),
    body('target').optional().isInt({ min: 1 })
      .withMessage('target must be an integer greater than 0'),
    body('progress').optional().isInt({ min: 0 }).withMessage('progress must be 0 or greater'),
    body('unit').optional().isString().withMessage('unit must be a string'),
    deadlineValidator(),
    validateRequest
  ],
  updateGoal
);
router.patch(
  '/:id/progress',
  [
    idValidator,
    body('delta').isInt().withMessage('delta must be 1 or -1')
      .bail().toInt()
      .bail().custom((delta) => [1, -1].includes(Number(delta)))
      .withMessage('delta must be 1 or -1'),
    validateRequest
  ],
  updateGoalProgress
);
router.delete('/:id', idValidator, validateRequest, deleteGoal);

export default router;
