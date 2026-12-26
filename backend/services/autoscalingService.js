import SYSTEM_CONFIG from '../config/systemConfig.js';
import { getSupabaseAdmin } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { getAllHostsWithMetrics } from './hostService.js';
import { createVmAtomic } from './vmService.js';

const DEFAULT_CONFIG = {
  enabled: false,
  cpu_threshold_percent: 75,
  cooldown_seconds: 300,
  max_vms: 12,
  last_scaled_at: null,
  template: {
    name_prefix: 'autoscale-node',
    vcpu: 2,
    ram_gb: 4,
    os_image: 'Ubuntu Server',
  },
};

export async function getAutoscalingConfig() {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('system_settings')
    .select('value, updated_at')
    .eq('key', 'autoscaling_config')
    .maybeSingle();

  if (error) throw new AppError(`Failed to read auto-scaling config: ${error.message}`, 500, 'DB_ERROR');
  return { ...DEFAULT_CONFIG, ...(data?.value || {}), updated_at: data?.updated_at || null };
}

export async function updateAutoscalingConfig(patch, actorId) {
  const current = await getAutoscalingConfig();
  const next = {
    enabled: patch.enabled ?? current.enabled,
    cpu_threshold_percent: Number(patch.cpu_threshold_percent ?? current.cpu_threshold_percent),
    cooldown_seconds: Number(patch.cooldown_seconds ?? current.cooldown_seconds),
    max_vms: Number(patch.max_vms ?? current.max_vms),
    last_scaled_at: current.last_scaled_at,
    template: {
      name_prefix: patch.template?.name_prefix || current.template.name_prefix,
      vcpu: Number(patch.template?.vcpu ?? current.template.vcpu),
      ram_gb: Number(patch.template?.ram_gb ?? current.template.ram_gb),
      os_image: patch.template?.os_image || current.template.os_image,
    },
  };

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('system_settings').upsert(
    {
      key: 'autoscaling_config',
      value: next,
      updated_by: actorId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );

  if (error) throw new AppError(`Failed to save auto-scaling config: ${error.message}`, 500, 'DB_ERROR');
  return next;
}

/**
 * Evaluates current cluster average CPU utilization against the configured threshold.
 * Creates at most 1 template VM per invocation if cooldown & max_vms guardrails pass.
 */
export async function evaluateAutoscaling({ actorId, tenantId, simulatedCpuPct = null }) {
  const config = await getAutoscalingConfig();
  const { summary } = await getAllHostsWithMetrics();
  const supabase = getSupabaseAdmin();

  const { count: runningCount } = await supabase
    .from('vms')
    .select('id', { count: 'exact', head: true })
    .eq('status', SYSTEM_CONFIG.VM_STATUSES.RUNNING);

  const observedCpuPct =
    simulatedCpuPct !== null && simulatedCpuPct !== undefined
      ? Number(simulatedCpuPct)
      : summary.cpu_utilization_pct;

  if (!config.enabled) {
    return {
      scaled: false,
      reason: 'Auto-scaling is currently disabled.',
      observed_cpu_pct: observedCpuPct,
      threshold_pct: config.cpu_threshold_percent,
      running_vms: runningCount || 0,
    };
  }

  if (observedCpuPct < config.cpu_threshold_percent) {
    return {
      scaled: false,
      reason: `CPU utilization (${observedCpuPct}%) is below threshold (${config.cpu_threshold_percent}%).`,
      observed_cpu_pct: observedCpuPct,
      threshold_pct: config.cpu_threshold_percent,
      running_vms: runningCount || 0,
    };
  }

  if ((runningCount || 0) >= config.max_vms) {
    return {
      scaled: false,
      reason: `Max Running VM cap (${config.max_vms}) reached. Scale-out halted to prevent runaway loops.`,
      observed_cpu_pct: observedCpuPct,
      threshold_pct: config.cpu_threshold_percent,
      running_vms: runningCount || 0,
    };
  }

  if (config.last_scaled_at) {
    const elapsedSec = (Date.now() - new Date(config.last_scaled_at).getTime()) / 1000;
    if (elapsedSec < config.cooldown_seconds) {
      return {
        scaled: false,
        reason: `Cooldown active (${Math.ceil(config.cooldown_seconds - elapsedSec)}s remaining).`,
        observed_cpu_pct: observedCpuPct,
        threshold_pct: config.cpu_threshold_percent,
        running_vms: runningCount || 0,
      };
    }
  }

  // Pick explicit tenant or fallback to first tenant in DB
  let targetTenantId = tenantId;
  if (!targetTenantId) {
    const { data: firstTenant } = await supabase
      .from('tenants')
      .select('id')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    targetTenantId = firstTenant?.id;
  }

  if (!targetTenantId) {
    throw new AppError('No tenant available for auto-scaled VM.', 400, 'NO_TENANT');
  }

  const vmName = `${config.template.name_prefix}-${Date.now().toString().slice(-5)}`;
  const createdVm = await createVmAtomic({
    name: vmName,
    tenantId: targetTenantId,
    actorId,
    vcpu: config.template.vcpu,
    ramGb: config.template.ram_gb,
    osImage: config.template.os_image,
  });

  await supabase.from('vm_events').insert({
    vm_id: createdVm.id,
    tenant_id: targetTenantId,
    actor_id: actorId,
    event_type: SYSTEM_CONFIG.EVENT_TYPES.AUTO_SCALED,
    previous_status: null,
    new_status: SYSTEM_CONFIG.VM_STATUSES.RUNNING,
    new_host_id: createdVm.host_id,
    metadata: {
      vm_name: createdVm.name,
      observed_cpu_pct: observedCpuPct,
      threshold_pct: config.cpu_threshold_percent,
      template: config.template,
    },
  });

  const updatedConfig = { ...config, last_scaled_at: new Date().toISOString() };
  await supabase.from('system_settings').upsert(
    {
      key: 'autoscaling_config',
      value: updatedConfig,
      updated_by: actorId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );

  return {
    scaled: true,
    reason: `Cluster CPU (${observedCpuPct}%) exceeded threshold (${config.cpu_threshold_percent}%). Provisioned ${createdVm.name}.`,
    observed_cpu_pct: observedCpuPct,
    threshold_pct: config.cpu_threshold_percent,
    vm: createdVm,
  };
}
