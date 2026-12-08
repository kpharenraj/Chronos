import { Router } from 'express';
import { body, param } from 'express-validator';
import {
  createTodo,
  deleteTodo,
  getTodos,
  updateTodo
} from '../controllers/todoController.js';
import authenticate from '../middleware/auth.js';
import validateRequest from '../middleware/validateRequest.js';
import { isValidDateStr } from '../utils/dates.js';

const router = Router();
const idValidator = param('id').isMongoId().withMessage('id must be a valid MongoDB ObjectId');
const dueDateValidator = () => body('dueDate')
  .optional({ nullable: true })
  .isString()
  .withMessage('dueDate must be a YYYY-MM-DD date')
  .bail()
  .custom(isValidDateStr)
  .withMessage('dueDate must be a valid YYYY-MM-DD date');

router.use(authenticate);

router.get('/', getTodos);
router.post(
  '/',
  [
    body('title').isString().withMessage('title must be a string').bail().trim().notEmpty()
      .withMessage('title is required'),
    body('priority').optional().isIn(['high', 'medium', 'low'])
      .withMessage('priority must be high, medium, or low'),
    dueDateValidator(),
    body('done').optional().isBoolean().withMessage('done must be a boolean'),
    validateRequest
  ],
  createTodo
);
router.put(
  '/:id',
  [
    idValidator,
    body('title').optional().isString().withMessage('title must be a string')
      .bail().trim().notEmpty().withMessage('title cannot be empty'),
    body('priority').optional().isIn(['high', 'medium', 'low'])
      .withMessage('priority must be high, medium, or low'),
    dueDateValidator(),
    body('done').optional().isBoolean().withMessage('done must be a boolean'),
    validateRequest
  ],
  updateTodo
);
router.delete('/:id', idValidator, validateRequest, deleteTodo);

export default router;
