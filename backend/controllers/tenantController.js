import { z } from 'zod';
import { getSupabaseAdmin } from '../config/db.js';
import { sendSuccess } from '../utils/responseHandler.js';
import { isAdmin } from '../middleware/roleMiddleware.js';
import { AppError } from '../utils/errors.js';

const createTenantSchema = z.object({
  name: z.string().trim().min(2, 'Tenant name must be at least 2 characters.').max(80),
});

export async function listTenants(req, res, next) {
  try {
    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('tenants')
      .select('id, name, created_at')
      .order('name', { ascending: true });

    if (!isAdmin(req.user)) {
      query = query.eq('id', req.user.tenant_id);
    }

    const { data, error } = await query;
    if (error) throw new AppError(`Failed to fetch tenants: ${error.message}`, 500, 'DB_ERROR');

    // Enrich with VM count for admin view
    const { data: vms } = await supabase.from('vms').select('tenant_id, status');
    const counts = new Map();
    for (const vm of vms || []) {
      const c = counts.get(vm.tenant_id) || { total: 0, running: 0, stopped: 0, terminated: 0 };
      c.total += 1;
      if (vm.status === 'Running') c.running += 1;
      if (vm.status === 'Stopped') c.stopped += 1;
      if (vm.status === 'Terminated') c.terminated += 1;
      counts.set(vm.tenant_id, c);
    }

    const enriched = (data || []).map((t) => ({
      ...t,
      vm_counts: counts.get(t.id) || { total: 0, running: 0, stopped: 0, terminated: 0 },
    }));

    return sendSuccess(res, enriched, 'Tenants retrieved.');
  } catch (err) {
    return next(err);
  }
}

export async function createTenant(req, res, next) {
  try {
    const parsed = createTenantSchema.parse(req.body);
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('tenants')
      .insert({ name: parsed.name })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new AppError(`Tenant "${parsed.name}" already exists.`, 409, 'DUPLICATE_TENANT');
      }
      throw new AppError(`Failed to create tenant: ${error.message}`, 500, 'DB_ERROR');
    }

    return sendSuccess(res, data, 'Tenant created.', 201);
  } catch (err) {
    return next(err);
  }
}
