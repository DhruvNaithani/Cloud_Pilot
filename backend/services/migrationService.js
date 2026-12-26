import { getSupabaseAdmin } from '../config/db.js';
import { AppError, mapRpcErrorToStatus } from '../utils/errors.js';

/**
 * Atomic admin-only live migration of a Running VM to a target Active host.
 * Ensures source resources are released and target resources allocated atomically
 * without interrupting or double-counting billing periods.
 */
export async function migrateVm(vmId, targetHostId, actorId, reason = 'manual_migration') {
  const supabase = getSupabaseAdmin();

  const { data: rpcResult, error } = await supabase.rpc('migrate_vm_atomic', {
    p_vm_id: vmId,
    p_target_host_id: targetHostId,
    p_actor_id: actorId,
    p_reason: reason,
  });

  if (error) {
    throw new AppError(`Migration transaction failed: ${error.message}`, 500, 'RPC_ERROR');
  }

  if (!rpcResult?.success) {
    throw new AppError(
      rpcResult?.error || 'VM migration failed.',
      mapRpcErrorToStatus(rpcResult?.code),
      rpcResult?.code || 'MIGRATION_FAILED'
    );
  }

  return rpcResult;
}
