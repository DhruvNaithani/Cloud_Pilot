import { z } from 'zod';
import { getSupabaseAdmin } from '../config/db.js';
import { sendSuccess } from '../utils/responseHandler.js';
import { isAdmin } from '../middleware/roleMiddleware.js';
import { AppError } from '../utils/errors.js';

const createTenantSchema = z.object({
  name: z.string().trim().min(2, 'Tenant name must be at least 2 characters.').max(80),
});

const tenantIdSchema = z.string().uuid('Invalid tenant ID.');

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

export async function deleteTenant(req, res, next) {
  try {
    const tenantId = tenantIdSchema.parse(req.params.id);
    const supabase = getSupabaseAdmin();

    const { data: tenant, error: fetchError } = await supabase
      .from('tenants')
      .select('id, name')
      .eq('id', tenantId)
      .maybeSingle();

    if (fetchError) {
      throw new AppError(`Failed to look up tenant: ${fetchError.message}`, 500, 'DB_ERROR');
    }
    if (!tenant) {
      throw new AppError('Tenant not found.', 404, 'TENANT_NOT_FOUND');
    }

    const [
      { count: vmCount, error: vmErr },
      { count: eventCount, error: eventErr },
      { count: profileCount, error: profileErr },
    ] = await Promise.all([
      supabase.from('vms').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId),
      supabase.from('vm_events').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId),
    ]);

    if (vmErr || eventErr || profileErr) {
      const msg = vmErr?.message || eventErr?.message || profileErr?.message;
      throw new AppError(`Failed to check tenant dependencies: ${msg}`, 500, 'DB_ERROR');
    }

    if ((vmCount || 0) > 0) {
      throw new AppError(
        `Cannot delete "${tenant.name}": it has ${vmCount} VM record(s) (including terminated history).`,
        409,
        'TENANT_HAS_VMS'
      );
    }

    if ((eventCount || 0) > 0) {
      throw new AppError(
        `Cannot delete "${tenant.name}": it has ${eventCount} audit/billing event record(s).`,
        409,
        'TENANT_HAS_EVENTS'
      );
    }

    if ((profileCount || 0) > 0) {
      throw new AppError(
        `Cannot delete "${tenant.name}": ${profileCount} user profile(s) are still assigned to this tenant.`,
        409,
        'TENANT_HAS_USERS'
      );
    }

    const { error: deleteError } = await supabase.from('tenants').delete().eq('id', tenantId);
    if (deleteError) {
      if (deleteError.code === '23503') {
        throw new AppError(
          `Cannot delete "${tenant.name}" because related records still reference it.`,
          409,
          'TENANT_IN_USE'
        );
      }
      throw new AppError(`Failed to delete tenant: ${deleteError.message}`, 500, 'DB_ERROR');
    }

    return sendSuccess(res, tenant, `Tenant "${tenant.name}" removed.`);
  } catch (err) {
    return next(err);
  }
}
