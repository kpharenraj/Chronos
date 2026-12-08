import { Router } from 'express';
import { body } from 'express-validator';
import { applyTemplate, listTemplates } from '../controllers/templateController.js';
import authenticate from '../middleware/auth.js';
import validateRequest from '../middleware/validateRequest.js';

const router = Router();
router.use(authenticate);
router.get('/', listTemplates);
router.post(
  '/apply',
  [
    body('template').isString().withMessage('template is required'),
    body('mode').isIn(['append', 'replace']).withMessage('mode must be append or replace'),
    body('confirm').optional().isBoolean().withMessage('confirm must be a boolean').bail()
      .toBoolean(),
    validateRequest
  ],
  applyTemplate
);

export default router;
