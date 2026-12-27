import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireAdmin } from '../middleware/roleMiddleware.js';
import { createTenant, deleteTenant, listTenants } from '../controllers/tenantController.js';
import { getTenantBill } from '../controllers/billingController.js';

const router = Router();
router.use(authenticate);

router.get('/', listTenants);
router.post('/', requireAdmin, createTenant);
router.get('/:id/bill', getTenantBill);
router.delete('/:id', requireAdmin, deleteTenant);

export default router;
