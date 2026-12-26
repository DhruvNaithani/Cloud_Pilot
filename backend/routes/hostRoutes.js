import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireAdmin } from '../middleware/roleMiddleware.js';
import {
  getHeatmap,
  listHosts,
  previewConsolidation,
  runConsolidation,
  updateHostPower,
} from '../controllers/hostController.js';

const router = Router();
router.use(authenticate);

router.get('/', listHosts);
router.get('/heatmap', requireAdmin, getHeatmap);
router.get('/consolidation/preview', requireAdmin, previewConsolidation);
router.post('/consolidate', requireAdmin, runConsolidation);
router.patch('/:id/power', requireAdmin, updateHostPower);

export default router;
