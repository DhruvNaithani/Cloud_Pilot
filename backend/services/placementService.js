import SYSTEM_CONFIG from '../config/systemConfig.js';
import { getSupabaseAdmin } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { validateVmResourceRequest } from '../utils/resourceCalculator.js';

const VALID_POLICIES = Object.values(SYSTEM_CONFIG.PLACEMENT_POLICIES);

/**
 * Pure placement algorithm selector.
 *
 * Best-Fit score (lower is better):
 *   score = (remainingCpu / totalAllocatableCpu) + (remainingRam / totalRam)
 * Tie-breaking: deterministic ascending host name.
 *
 * First-Fit:
 *   First Active host in ascending name order that fits vCPU and RAM.
 */
export function selectHost(hostMetrics, request, policy = SYSTEM_CONFIG.DEFAULT_PLACEMENT_POLICY) {
  const normalizedPolicy = String(policy || SYSTEM_CONFIG.DEFAULT_PLACEMENT_POLICY).toLowerCase();
  if (!VALID_POLICIES.includes(normalizedPolicy)) {
    throw new AppError(
      `Invalid placement policy "${policy}". Must be one of: ${VALID_POLICIES.join(', ')}.`,
      400,
      'INVALID_POLICY'
    );
  }

  const validation = validateVmResourceRequest({
    vcpu: request.vcpu,
    ram_gb: request.ram_gb,
  });
  if (!validation.valid) {
    return {
      host: null,
      policy: normalizedPolicy,
      score: null,
      code: validation.code,
      reason: validation.error,
    };
  }

  const reqCpu = validation.vcpu;
  const reqRam = validation.ram_gb;
  const excludeHostId = request.excludeHostId || null;

  const sortedHosts = [...hostMetrics].sort((a, b) => a.name.localeCompare(b.name));
  const candidates = sortedHosts.filter((h) => h.id !== excludeHostId);

  if (candidates.length === 0) {
    return {
      host: null,
      policy: normalizedPolicy,
      score: null,
      code: 'INSUFFICIENT_CAPACITY',
      reason: 'No eligible host is available for placement.',
    };
  }

  const maxHostCpu = Math.max(...candidates.map((h) => Number(h.virtual_cpu_limit)));
  const maxHostRam = Math.max(...candidates.map((h) => Number(h.total_ram_gb)));
  if (reqCpu > maxHostCpu) {
    return {
      host: null,
      policy: normalizedPolicy,
      score: null,
      code: 'EXCEEDS_MAX_HOST_CAPACITY',
      reason: `Requested ${reqCpu} vCPU exceeds maximum host capacity (${maxHostCpu} vCPU).`,
    };
  }
  if (reqRam > maxHostRam) {
    return {
      host: null,
      policy: normalizedPolicy,
      score: null,
      code: 'EXCEEDS_MAX_HOST_CAPACITY',
      reason: `Requested ${formatNumber(reqRam)} GB RAM exceeds maximum host capacity (${formatNumber(maxHostRam)} GB RAM).`,
    };
  }

  let anyActive = false;
  let anyCpuFits = false;
  let anyRamFits = false;
  let anyPoweredOffFits = false;

  const eligible = [];

  for (const host of candidates) {
    const freeCpu = Number(host.free_vcpu);
    const freeRam = Number(host.free_ram_gb);
    const totalCpuLimit = Number(host.virtual_cpu_limit);
    const totalRam = Number(host.total_ram_gb);

    if (host.power_state !== SYSTEM_CONFIG.HOST_POWER_STATES.ACTIVE) {
      if (freeCpu >= reqCpu && freeRam >= reqRam) {
        anyPoweredOffFits = true;
      }
      continue;
    }

    anyActive = true;
    if (freeCpu >= reqCpu) anyCpuFits = true;
    if (freeRam >= reqRam) anyRamFits = true;

    if (freeCpu >= reqCpu && freeRam >= reqRam) {
      const remainingCpu = freeCpu - reqCpu;
      const remainingRam = freeRam - reqRam;
      const score =
        remainingCpu / totalCpuLimit + remainingRam / totalRam;
      eligible.push({ host, score });
    }
  }

  if (eligible.length === 0) {
    let reason;
    if (!anyActive) {
      reason = 'No active host is available. Power on a host before provisioning.';
    } else if (!anyRamFits) {
      reason = `No host has ${formatNumber(reqRam)} GB free RAM.`;
    } else if (!anyCpuFits) {
      reason = `No host has ${reqCpu} free vCPU.`;
    } else {
      reason = `No single host has both ${reqCpu} free vCPU and ${formatNumber(reqRam)} GB free RAM.`;
    }

    if (anyPoweredOffFits) {
      reason += ' One or more Powered Off hosts could fit if powered on.';
    }

    return { host: null, policy: normalizedPolicy, score: null, reason };
  }

  if (normalizedPolicy === SYSTEM_CONFIG.PLACEMENT_POLICIES.FIRST_FIT) {
    const chosen = eligible[0];
    return {
      host: chosen.host,
      policy: normalizedPolicy,
      score: Number(chosen.score.toFixed(6)),
      reason: null,
    };
  }

  // Best-Fit: lowest normalized remaining capacity score; deterministic name tie-breaker
  eligible.sort((a, b) => {
    if (Math.abs(a.score - b.score) > 1e-9) {
      return a.score - b.score;
    }
    return a.host.name.localeCompare(b.host.name);
  });

  const best = eligible[0];
  return {
    host: best.host,
    policy: normalizedPolicy,
    score: Number(best.score.toFixed(6)),
    reason: null,
  };
}

function formatNumber(n) {
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
}

export async function getPlacementPolicy() {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('system_settings')
    .select('value, updated_at, updated_by')
    .eq('key', 'placement_policy')
    .maybeSingle();

  if (error) {
    throw new AppError(`Failed to read placement policy: ${error.message}`, 500, 'DB_ERROR');
  }

  const policy = data?.value?.policy || SYSTEM_CONFIG.DEFAULT_PLACEMENT_POLICY;
  return {
    policy,
    available_policies: VALID_POLICIES,
    updated_at: data?.updated_at || null,
    updated_by: data?.updated_by || null,
  };
}

export async function updatePlacementPolicy(policy, actorId) {
  const normalized = String(policy || '').toLowerCase();
  if (!VALID_POLICIES.includes(normalized)) {
    throw new AppError(
      `Invalid placement policy "${policy}". Allowed: ${VALID_POLICIES.join(', ')}.`,
      400,
      'INVALID_POLICY'
    );
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('system_settings')
    .upsert(
      {
        key: 'placement_policy',
        value: { policy: normalized },
        updated_by: actorId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    )
    .select('value, updated_at, updated_by')
    .single();

  if (error) {
    throw new AppError(`Failed to update placement policy: ${error.message}`, 500, 'DB_ERROR');
  }

  return {
    policy: data.value.policy,
    available_policies: VALID_POLICIES,
    updated_at: data.updated_at,
    updated_by: data.updated_by,
  };
}
