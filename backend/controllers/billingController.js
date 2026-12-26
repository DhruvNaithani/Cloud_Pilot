import { sendSuccess, sendError } from '../utils/responseHandler.js';
import { ensureTenantAccess } from '../middleware/roleMiddleware.js';
import { getTenantBillFromDb } from '../services/billingService.js';

export async function getTenantBill(req, res, next) {
  try {
    const tenantId = req.params.id;
    if (!ensureTenantAccess(req.user, tenantId)) {
      return sendError(
        res,
        'You do not have permission to view billing for this tenant.',
        403,
        'FORBIDDEN'
      );
    }

    const bill = await getTenantBillFromDb(tenantId);
    return sendSuccess(res, bill, 'Tenant billing calculated successfully.');
  } catch (err) {
    return next(err);
  }
}
