import SYSTEM_CONFIG from '../config/systemConfig.js';
import { getSupabaseAdmin } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { calculateClusterSummary, calculateHostMetrics } from '../utils/resourceCalculator.js';

export async function getAllHostsWithMetrics() {
  const supabase = getSupabaseAdmin();

  const [{ data: hosts, error: hErr }, { data: vms, error: vErr }] = await Promise.all([
    supabase.from('hosts').select('*').order('name', { ascending: true }),
    supabase.from('vms').select('id, host_id, vcpu, ram_gb, status'),
  ]);

  if (hErr) throw new AppError(`Failed to fetch hosts: ${hErr.message}`, 500, 'DB_ERROR');
  if (vErr) throw new AppError(`Failed to fetch VM allocations: ${vErr.message}`, 500, 'DB_ERROR');

  const hostMetrics = calculateHostMetrics(hosts || [], vms || []);
  const clusterSummary = calculateClusterSummary(hostMetrics);

  return {
    hosts: hostMetrics,
    summary: clusterSummary,
    system_limits: {
      expected_host_count: SYSTEM_CONFIG.PHYSICAL_HOSTS,
      physical_cpu_per_host: SYSTEM_CONFIG.PHYSICAL_CPU_CORES_PER_HOST,
      virtual_cpu_limit_per_host: SYSTEM_CONFIG.VIRTUAL_CPU_CAPACITY_PER_HOST,
      cpu_overcommit_ratio: SYSTEM_CONFIG.CPU_OVERCOMMIT_RATIO,
      ram_gb_per_host: SYSTEM_CONFIG.PHYSICAL_RAM_GB_PER_HOST,
      ram_overcommit_allowed: SYSTEM_CONFIG.RAM_OVERCOMMIT_ALLOWED,
    },
  };
}

export async function setHostPowerState(hostId, powerState) {
  const allowed = Object.values(SYSTEM_CONFIG.HOST_POWER_STATES);
  if (!allowed.includes(powerState)) {
    throw new AppError(
      `Invalid power state "${powerState}". Allowed: ${allowed.join(', ')}.`,
      400,
      'INVALID_INPUT'
    );
  }

  const supabase = getSupabaseAdmin();

  if (powerState === SYSTEM_CONFIG.HOST_POWER_STATES.POWERED_OFF) {
    const { count, error: cErr } = await supabase
      .from('vms')
      .select('id', { count: 'exact', head: true })
      .eq('host_id', hostId)
      .eq('status', SYSTEM_CONFIG.VM_STATUSES.RUNNING);

    if (cErr) throw new AppError(`Failed to check running VMs: ${cErr.message}`, 500, 'DB_ERROR');
    if (count > 0) {
      throw new AppError(
        `Cannot power off host while ${count} Running VM(s) are assigned to it. Migrate or stop them first.`,
        409,
        'HOST_NOT_EMPTY'
      );
    }
  }

  const { data, error } = await supabase
    .from('hosts')
    .update({ power_state: powerState })
    .eq('id', hostId)
    .select('*')
    .maybeSingle();

  if (error) throw new AppError(`Failed to update host power state: ${error.message}`, 500, 'DB_ERROR');
  if (!data) throw new AppError('Host not found.', 404, 'NOT_FOUND');

  await supabase.rpc('record_host_snapshots');
  return data;
}

export async function getHostHeatmapSnapshots(limitPerHost = 12) {
  const supabase = getSupabaseAdmin();
  const limit = Math.min(Math.max(Number(limitPerHost) || 12, 1), 48);

  const [{ data: hosts, error: hErr }, { data: snapshots, error: sErr }] = await Promise.all([
    supabase.from('hosts').select('id, name, power_state').order('name', { ascending: true }),
    supabase
      .from('host_utilization_snapshots')
      .select('*')
      .order('recorded_at', { ascending: false })
      .limit(limit * SYSTEM_CONFIG.PHYSICAL_HOSTS),
  ]);

  if (hErr) throw new AppError(`Failed to fetch hosts: ${hErr.message}`, 500, 'DB_ERROR');
  if (sErr) throw new AppError(`Failed to fetch utilization snapshots: ${sErr.message}`, 500, 'DB_ERROR');

  const grouped = (hosts || []).map((host) => {
    const hostSnaps = (snapshots || [])
      .filter((s) => s.host_id === host.id)
      .slice(0, limit)
      .reverse();
    return {
      host_id: host.id,
      host_name: host.name,
      power_state: host.power_state,
      snapshots: hostSnaps,
    };
  });

  return grouped;
}
