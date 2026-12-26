import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireAdmin } from '../middleware/roleMiddleware.js';
import {
  createVm,
  deleteVm,
  getOsImages,
  getVm,
  getVmRecommendation,
  listVms,
  migrateVmExplicit,
  patchVm,
} from '../controllers/vmController.js';

const router = Router();
router.use(authenticate);

router.get('/os-images', getOsImages);
router.post('/recommend', getVmRecommendation);

router.get('/', listVms);
router.post('/', createVm);
router.get('/:id', getVm);
router.patch('/:id', patchVm);
router.post('/:id/migrate', requireAdmin, migrateVmExplicit);
router.delete('/:id', deleteVm);

export default router;
