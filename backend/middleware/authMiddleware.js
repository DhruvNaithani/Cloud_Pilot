import { getSupabaseAdmin } from '../config/db.js';
import { sendError } from '../utils/responseHandler.js';

/**
 * Verifies Supabase JWT access token via Supabase Auth and loads the
 * authoritative user profile (role, tenant_id) from PostgreSQL.
 * Never trusts role or tenant_id provided by the client.
 */
export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return sendError(res, 'Authentication token is required.', 401, 'UNAUTHORIZED');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return sendError(res, 'Authentication token is missing.', 401, 'UNAUTHORIZED');
    }

    const supabase = getSupabaseAdmin();
    const { data: userData, error: authError } = await supabase.auth.getUser(token);

    if (authError || !userData?.user) {
      return sendError(res, 'Invalid or expired authentication token.', 401, 'UNAUTHORIZED');
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, full_name, role, tenant_id, created_at, tenants(id, name)')
      .eq('id', userData.user.id)
      .single();

    if (profileError || !profile) {
      return sendError(
        res,
        'User profile not found. Ask an administrator to create your profile record.',
        403,
        'PROFILE_MISSING'
      );
    }

    req.user = {
      id: userData.user.id,
      email: userData.user.email,
      full_name: profile.full_name,
      role: profile.role,
      tenant_id: profile.tenant_id,
      tenant_name: profile.tenants?.name || null,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}
