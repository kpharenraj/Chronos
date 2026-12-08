import { Router } from 'express';
import { body, param } from 'express-validator';
import {
  createBlock,
  clearDay,
  copyDay,
  deleteBlock,
  getBlocks,
  splitBlock,
  updateBlock
} from '../controllers/blockController.js';
import authenticate from '../middleware/auth.js';
import validateRequest from '../middleware/validateRequest.js';

const router = Router();
const timeValidator = (field) => body(field)
  .isString()
  .withMessage(`${field} must be a string`)
  .bail()
  .matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  .withMessage(`${field} must use HH:mm format`);
const daysValidator = (required) => {
  const validator = body('daysOfWeek');
  if (!required) validator.optional();
  return validator
    .isArray({ min: 1 })
    .withMessage('daysOfWeek must contain at least one day')
    .bail()
    .custom((days) => days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6))
    .withMessage('daysOfWeek values must be integers from 0 to 6');
};
const idValidator = param('id').isMongoId().withMessage('id must be a valid MongoDB ObjectId');
const dayValidator = (field) => body(field)
  .isInt({ min: 0, max: 6 })
  .withMessage(`${field} must be an integer from 0 to 6`)
  .bail()
  .toInt();
const startValidator = (required) => {
  const validator = timeValidator('startTime');
  if (!required) validator.optional();
  return validator;
};
const endValidator = (required) => {
  const validator = timeValidator('endTime');
  if (!required) validator.optional();
  return validator.custom((endTime, { req }) => {
    if (typeof req.body.startTime === 'string' && endTime <= req.body.startTime) {
      throw new Error('endTime must be after startTime');
    }
    return true;
  });
};

router.use(authenticate);

router.get('/', getBlocks);
router.post(
  '/copy-day',
  [
    dayValidator('fromDay'),
    body('toDays')
      .isArray({ min: 1 })
      .withMessage('toDays must contain at least one day')
      .bail()
      .custom((days) => (
        days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)
        && new Set(days).size === days.length
      ))
      .withMessage('toDays must contain unique integers from 0 to 6'),
    body('replace').optional().isBoolean().withMessage('replace must be a boolean')
      .bail().toBoolean(),
    validateRequest
  ],
  copyDay
);
router.post(
  '/clear-day',
  [dayValidator('day'), validateRequest],
  clearDay
);
router.post(
  '/:id/split',
  [idValidator, dayValidator('day'), validateRequest],
  splitBlock
);
router.post(
  '/',
  [
    body('title').isString().withMessage('title must be a string').bail().trim().notEmpty()
      .withMessage('title is required'),
    startValidator(true),
    endValidator(true),
    body('category').optional({ nullable: true })
      .isIn(['Routine', 'College', 'Fitness', 'Study', 'Leisure'])
      .withMessage('category is invalid'),
    daysValidator(true),
    body('color').optional().isString().withMessage('color must be a string'),
    body('type').optional().isIn(['fixed', 'flexible'])
      .withMessage('type must be fixed or flexible'),
    body('tasks').optional().isArray().withMessage('tasks must be an array'),
    body('note').optional({ nullable: true }).isString()
      .withMessage('note must be a string').bail().isLength({ max: 200 })
      .withMessage('note must be at most 200 characters'),
    validateRequest
  ],
  createBlock
);
router.put(
  '/:id',
  [
    idValidator,
    body('title').optional().isString().withMessage('title must be a string')
      .bail().trim().notEmpty().withMessage('title cannot be empty'),
    startValidator(false),
    endValidator(false),
    body('category').optional({ nullable: true })
      .isIn(['Routine', 'College', 'Fitness', 'Study', 'Leisure'])
      .withMessage('category is invalid'),
    daysValidator(false),
    body('color').optional().isString().withMessage('color must be a string'),
    body('type').optional().isIn(['fixed', 'flexible'])
      .withMessage('type must be fixed or flexible'),
    body('tasks').optional().isArray().withMessage('tasks must be an array'),
    body('note').optional({ nullable: true }).isString()
      .withMessage('note must be a string').bail().isLength({ max: 200 })
      .withMessage('note must be at most 200 characters'),
    validateRequest
  ],
  updateBlock
);
router.delete('/:id', idValidator, validateRequest, deleteBlock);

export default router;
