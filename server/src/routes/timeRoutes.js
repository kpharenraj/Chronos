import { Router } from 'express';
import { getTime } from '../controllers/timeController.js';
import authenticate from '../middleware/auth.js';

const router = Router();

router.get('/', authenticate, getTime);

export default router;
