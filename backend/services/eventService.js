import { getSupabaseAdmin } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { isAdmin } from '../middleware/roleMiddleware.js';

export async function listEventsForUser(user, filters = {}) {
  const supabase = getSupabaseAdmin();
  const limit = Math.min(Math.max(Number(filters.limit) || 100, 1), 500);

  let query = supabase
    .from('vm_events')
    .select(
      `
      id, vm_id, tenant_id, actor_id, event_type,
      previous_status, new_status, previous_host_id, new_host_id,
      metadata, created_at,
      vms(name),
      tenants(name),
      prev_host:hosts!vm_events_previous_host_id_fkey(name),
      new_host:hosts!vm_events_new_host_id_fkey(name)
    `
    )
    .order('created_at', { ascending: false })
    .limit(limit);

  // Strict tenant isolation
  if (!isAdmin(user)) {
    query = query.eq('tenant_id', user.tenant_id);
  } else if (filters.tenant_id) {
    query = query.eq('tenant_id', filters.tenant_id);
  }

  if (filters.vm_id) {
    query = query.eq('vm_id', filters.vm_id);
  }
  if (filters.event_type) {
    query = query.eq('event_type', filters.event_type);
  }

  const { data, error } = await query;
  if (error) {
    throw new AppError(`Failed to fetch activity events: ${error.message}`, 500, 'DB_ERROR');
  }

  return (data || []).map((row) => ({
    id: row.id,
    vm_id: row.vm_id,
    vm_name: row.vms?.name || row.metadata?.vm_name || null,
    tenant_id: row.tenant_id,
    tenant_name: row.tenants?.name || null,
    actor_id: row.actor_id,
    event_type: row.event_type,
    previous_status: row.previous_status,
    new_status: row.new_status,
    previous_host_id: row.previous_host_id,
    previous_host_name: row.prev_host?.name || row.metadata?.source_host_name || null,
    new_host_id: row.new_host_id,
    new_host_name: row.new_host?.name || row.metadata?.target_host_name || row.metadata?.host_name || null,
    metadata: row.metadata || {},
    created_at: row.created_at,
  }));
}
