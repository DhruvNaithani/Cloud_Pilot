import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireAdmin } from '../middleware/roleMiddleware.js';
import {
  getAutoscaling,
  getPlacement,
  patchAutoscaling,
  patchPlacement,
  runAutoscalingCheck,
} from '../controllers/settingsController.js';

const router = Router();
router.use(authenticate);

router.get('/placement', getPlacement);
router.patch('/placement', requireAdmin, patchPlacement);

router.get('/autoscaling', requireAdmin, getAutoscaling);
router.patch('/autoscaling', requireAdmin, patchAutoscaling);
router.post('/autoscaling/evaluate', requireAdmin, runAutoscalingCheck);

export default router;
