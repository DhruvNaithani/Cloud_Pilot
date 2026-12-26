import SYSTEM_CONFIG from '../config/systemConfig.js';
import { getSupabaseAdmin } from '../config/db.js';
import { AppError, mapRpcErrorToStatus } from '../utils/errors.js';
import { validateVmResourceRequest } from '../utils/resourceCalculator.js';
import { isAdmin } from '../middleware/roleMiddleware.js';
import { getPlacementPolicy } from './placementService.js';

export async function listOsImages() {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('os_images')
    .select('*')
    .eq('is_active', true)
    .order('name', { ascending: true });

  if (error) throw new AppError(`Failed to fetch OS images: ${error.message}`, 500, 'DB_ERROR');
  return data || [];
}

export async function listVmsForUser(user, filters = {}) {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from('vms')
    .select('*, tenants(id, name), hosts(id, name, power_state)')
    .order('created_at', { ascending: false });

  // Strict server-side tenant isolation
  if (!isAdmin(user)) {
    query = query.eq('tenant_id', user.tenant_id);
  } else if (filters.tenant_id) {
    query = query.eq('tenant_id', filters.tenant_id);
  }

  if (filters.status) {
    query = query.eq('status', filters.status);
  }
  if (filters.host_id) {
    query = query.eq('host_id', filters.host_id);
  }

  const { data, error } = await query;
  if (error) throw new AppError(`Failed to fetch VMs: ${error.message}`, 500, 'DB_ERROR');

  let result = (data || []).map(formatVmRecord);

  if (filters.search) {
    const q = filters.search.trim().toLowerCase();
    result = result.filter(
      (vm) =>
        vm.name.toLowerCase().includes(q) ||
        vm.os_image.toLowerCase().includes(q) ||
        (vm.host_name || '').toLowerCase().includes(q) ||
        (vm.tenant_name || '').toLowerCase().includes(q)
    );
  }

  return result;
}

export async function getVmByIdForUser(vmId, user) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('vms')
    .select('*, tenants(id, name), hosts(id, name, power_state)')
    .eq('id', vmId)
    .maybeSingle();

  if (error) throw new AppError(`Failed to fetch VM: ${error.message}`, 500, 'DB_ERROR');
  if (!data) throw new AppError('VM not found.', 404, 'NOT_FOUND');

  // Strict tenant isolation: never leak another tenant's VM
  if (!isAdmin(user) && data.tenant_id !== user.tenant_id) {
    throw new AppError('You do not have permission to access this VM.', 403, 'FORBIDDEN');
  }

  return formatVmRecord(data);
}

export async function createVmAtomic({ name, tenantId, actorId, vcpu, ramGb, osImage, policy }) {
  // Strictly validate requested resources BEFORE any database queries, placement, or event logging.
  // Never silently cap or reduce user-requested CPU/RAM.
  const validation = validateVmResourceRequest({ vcpu, ramGb });
  if (!validation.valid) {
    throw new AppError(validation.error, 400, validation.code);
  }
  const requestedVcpu = validation.vcpu;
  const requestedRamGb = validation.ram_gb;

  const supabase = getSupabaseAdmin();

  // Validate tenant exists
  const { data: tenant, error: tErr } = await supabase
    .from('tenants')
    .select('id, name')
    .eq('id', tenantId)
    .maybeSingle();

  if (tErr) throw new AppError(`Failed to validate tenant: ${tErr.message}`, 500, 'DB_ERROR');
  if (!tenant) throw new AppError('Selected tenant does not exist.', 400, 'INVALID_TENANT');

  // Validate OS image exists in catalogue
  const { data: osList } = await supabase
    .from('os_images')
    .select('name, min_vcpu, min_ram_gb')
    .eq('is_active', true);

  if (osList && osList.length > 0) {
    const match = osList.find((o) => o.name.toLowerCase() === osImage.trim().toLowerCase());
    if (!match) {
      throw new AppError(
        `Invalid OS image "${osImage}". Available images: ${osList.map((o) => o.name).join(', ')}.`,
        400,
        'INVALID_OS_IMAGE'
      );
    }
    if (requestedVcpu < match.min_vcpu || requestedRamGb < Number(match.min_ram_gb)) {
      throw new AppError(
        `${match.name} requires at least ${match.min_vcpu} vCPU and ${match.min_ram_gb} GB RAM.`,
        400,
        'MIN_REQUIREMENTS_NOT_MET'
      );
    }
    osImage = match.name;
  }

  const activePolicy = policy || (await getPlacementPolicy()).policy;

  const { data: rpcResult, error: rpcError } = await supabase.rpc('allocate_and_create_vm', {
    p_name: name.trim(),
    p_tenant_id: tenantId,
    p_actor_id: actorId,
    p_vcpu: requestedVcpu,
    p_ram_gb: requestedRamGb,
    p_os_image: osImage,
    p_policy: activePolicy,
  });

  if (rpcError) {
    throw new AppError(`VM allocation transaction failed: ${rpcError.message}`, 500, 'RPC_ERROR');
  }

  if (!rpcResult?.success) {
    throw new AppError(
      rpcResult?.error || 'Failed to allocate resources for VM.',
      mapRpcErrorToStatus(rpcResult?.code),
      rpcResult?.code || 'ALLOCATION_FAILED'
    );
  }

  return {
    ...rpcResult.vm,
    tenant_name: tenant.name,
    host_name: rpcResult.host_name,
    placement_policy: rpcResult.policy,
    placement_score: rpcResult.score,
    event: rpcResult.event,
  };
}

function formatVmRecord(row) {
  return {
    id: row.id,
    name: row.name,
    tenant_id: row.tenant_id,
    tenant_name: row.tenants?.name || null,
    host_id: row.host_id,
    host_name: row.hosts?.name || null,
    host_power_state: row.hosts?.power_state || null,
    vcpu: Number(row.vcpu),
    ram_gb: Number(row.ram_gb),
    os_image: row.os_image,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}
