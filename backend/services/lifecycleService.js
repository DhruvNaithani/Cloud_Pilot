import { getSupabaseAdmin } from '../config/db.js';
import { AppError, mapRpcErrorToStatus } from '../utils/errors.js';
import { getVmByIdForUser } from './vmService.js';
import { getPlacementPolicy } from './placementService.js';

export async function stopVm(vmId, user) {
  // Enforce tenant authorization before mutating
  await getVmByIdForUser(vmId, user);

  const supabase = getSupabaseAdmin();
  const { data: rpcResult, error } = await supabase.rpc('lifecycle_stop_vm', {
    p_vm_id: vmId,
    p_actor_id: user.id,
  });

  if (error) {
    throw new AppError(`Stop VM transaction failed: ${error.message}`, 500, 'RPC_ERROR');
  }
  if (!rpcResult?.success) {
    throw new AppError(
      rpcResult?.error || 'Failed to stop VM.',
      mapRpcErrorToStatus(rpcResult?.code),
      rpcResult?.code || 'STOP_FAILED'
    );
  }

  return rpcResult;
}

export async function startVm(vmId, user) {
  await getVmByIdForUser(vmId, user);

  const supabase = getSupabaseAdmin();
  const { policy } = await getPlacementPolicy();

  const { data: rpcResult, error } = await supabase.rpc('lifecycle_start_vm', {
    p_vm_id: vmId,
    p_actor_id: user.id,
    p_policy: policy,
  });

  if (error) {
    throw new AppError(`Start VM transaction failed: ${error.message}`, 500, 'RPC_ERROR');
  }
  if (!rpcResult?.success) {
    throw new AppError(
      rpcResult?.error || 'Failed to start VM.',
      mapRpcErrorToStatus(rpcResult?.code),
      rpcResult?.code || 'START_FAILED'
    );
  }

  return rpcResult;
}

export async function terminateVm(vmId, user) {
  await getVmByIdForUser(vmId, user);

  const supabase = getSupabaseAdmin();
  const { data: rpcResult, error } = await supabase.rpc('lifecycle_terminate_vm', {
    p_vm_id: vmId,
    p_actor_id: user.id,
  });

  if (error) {
    throw new AppError(`Terminate VM transaction failed: ${error.message}`, 500, 'RPC_ERROR');
  }
  if (!rpcResult?.success) {
    throw new AppError(
      rpcResult?.error || 'Failed to terminate VM.',
      mapRpcErrorToStatus(rpcResult?.code),
      rpcResult?.code || 'TERMINATE_FAILED'
    );
  }

  return rpcResult;
}
