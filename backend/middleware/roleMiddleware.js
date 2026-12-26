import SYSTEM_CONFIG from '../config/systemConfig.js';
import { sendError } from '../utils/responseHandler.js';

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 'Authentication required.', 401, 'UNAUTHORIZED');
    }
    if (!allowedRoles.includes(req.user.role)) {
      return sendError(
        res,
        'You do not have permission to perform this action.',
        403,
        'FORBIDDEN'
      );
    }
    return next();
  };
}

export const requireAdmin = requireRole(SYSTEM_CONFIG.ROLES.ADMIN);

export function isAdmin(user) {
  return user?.role === SYSTEM_CONFIG.ROLES.ADMIN;
}

/**
 * Verifies the user is either an admin or belongs to the requested tenant.
 */
export function ensureTenantAccess(user, targetTenantId) {
  if (!user) return false;
  if (isAdmin(user)) return true;
  return Boolean(user.tenant_id && targetTenantId && user.tenant_id === targetTenantId);
}
