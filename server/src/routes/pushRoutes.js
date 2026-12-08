import { Router } from 'express';
import { body } from 'express-validator';
import {
  getPushPublicKey,
  subscribePush,
  unsubscribePush
} from '../controllers/pushController.js';
import authenticate from '../middleware/auth.js';
import validateRequest from '../middleware/validateRequest.js';

const router = Router();

router.use(authenticate);
router.get('/public-key', getPushPublicKey);
router.post(
  '/subscribe',
  [
    body('endpoint')
      .isURL({ protocols: ['https'], require_protocol: true })
      .withMessage('endpoint must be a valid HTTPS URL'),
    body('keys.p256dh')
      .isString()
      .matches(/^[A-Za-z0-9_-]+={0,2}$/)
      .withMessage('keys.p256dh must be a valid push key'),
    body('keys.auth')
      .isString()
      .matches(/^[A-Za-z0-9_-]+={0,2}$/)
      .withMessage('keys.auth must be a valid push key'),
    body('userAgent')
      .optional()
      .isString()
      .isLength({ max: 500 })
      .withMessage('userAgent must be at most 500 characters'),
    validateRequest
  ],
  subscribePush
);
router.delete(
  '/unsubscribe',
  [
    body('endpoint')
      .isURL({ protocols: ['https'], require_protocol: true })
      .withMessage('endpoint must be a valid HTTPS URL'),
    validateRequest
  ],
  unsubscribePush
);

export default router;
