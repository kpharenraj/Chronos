import { Router } from 'express';
import { body, param } from 'express-validator';
import {
  createBlock,
  deleteBlock,
  getBlocks,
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
  '/',
  [
    body('title').isString().withMessage('title must be a string').bail().trim().notEmpty()
      .withMessage('title is required'),
    startValidator(true),
    endValidator(true),
    body('category').optional().isIn(['Routine', 'College', 'Fitness', 'Study', 'Leisure'])
      .withMessage('category is invalid'),
    daysValidator(true),
    body('color').optional().isString().withMessage('color must be a string'),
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
    body('category').optional().isIn(['Routine', 'College', 'Fitness', 'Study', 'Leisure'])
      .withMessage('category is invalid'),
    daysValidator(false),
    body('color').optional().isString().withMessage('color must be a string'),
    validateRequest
  ],
  updateBlock
);
router.delete('/:id', idValidator, validateRequest, deleteBlock);

export default router;
