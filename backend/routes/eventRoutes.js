import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { listEvents } from '../controllers/eventController.js';

const router = Router();
router.use(authenticate);

router.get('/', listEvents);

export default router;
