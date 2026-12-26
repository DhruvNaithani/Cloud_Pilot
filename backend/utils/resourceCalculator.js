import SYSTEM_CONFIG from '../config/systemConfig.js';

/**
 * Round numeric values consistently to avoid floating-point drift.
 */
export function roundTo(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

/**
 * Strictly validates requested VM CPU/RAM against centralized single-host limits.
 * Never clamps, caps, or silently reduces user-requested resources.
 *
 * Returns { valid: true, vcpu, ram_gb } or { valid: false, code, error }.
 */
export function validateVmResourceRequest({ vcpu, ram_gb, ramGb }) {
  const rawRam = ram_gb !== undefined ? ram_gb : ramGb;

  if (
    vcpu === null ||
    vcpu === undefined ||
    vcpu === '' ||
    typeof vcpu === 'boolean' ||
    !Number.isFinite(Number(vcpu))
  ) {
    return {
      valid: false,
      code: 'INVALID_INPUT',
      error: 'vCPU must be a valid finite integer.',
    };
  }

  if (
    rawRam === null ||
    rawRam === undefined ||
    rawRam === '' ||
    typeof rawRam === 'boolean' ||
    !Number.isFinite(Number(rawRam))
  ) {
    return {
      valid: false,
      code: 'INVALID_INPUT',
      error: 'RAM must be a valid finite number in GB.',
    };
  }

  const parsedVcpu = Number(vcpu);
  const parsedRam = Number(rawRam);

  if (!Number.isInteger(parsedVcpu) || parsedVcpu < 1) {
    return {
      valid: false,
      code: 'INVALID_INPUT',
      error: 'vCPU must be a whole integer of at least 1.',
    };
  }

  if (parsedRam <= 0) {
    return {
      valid: false,
      code: 'INVALID_INPUT',
      error: 'RAM must be greater than 0 GB.',
    };
  }

  if (parsedVcpu > SYSTEM_CONFIG.VIRTUAL_CPU_CAPACITY_PER_HOST) {
    return {
      valid: false,
      code: 'EXCEEDS_MAX_HOST_CAPACITY',
      error: `Requested ${parsedVcpu} vCPU exceeds maximum host capacity (${SYSTEM_CONFIG.VIRTUAL_CPU_CAPACITY_PER_HOST} vCPU).`,
    };
  }

  if (parsedRam > SYSTEM_CONFIG.PHYSICAL_RAM_GB_PER_HOST) {
    const formattedRam = Number.isInteger(parsedRam)
      ? String(parsedRam)
      : String(roundTo(parsedRam, 2));
    return {
      valid: false,
      code: 'EXCEEDS_MAX_HOST_CAPACITY',
      error: `Requested ${formattedRam} GB RAM exceeds maximum host capacity (${SYSTEM_CONFIG.PHYSICAL_RAM_GB_PER_HOST} GB RAM).`,
    };
  }

  return {
    valid: true,
    vcpu: parsedVcpu,
    ram_gb: parsedRam,
  };
}

/**
 * Compute authoritative resource usage and capacity metrics for each host
 * strictly from currently Running VMs.
 */
export function calculateHostMetrics(hosts = [], vms = []) {
  const runningByHost = new Map();

  for (const vm of vms) {
    if (vm.status !== SYSTEM_CONFIG.VM_STATUSES.RUNNING) continue;
    const current = runningByHost.get(vm.host_id) || {
      used_vcpu: 0,
      used_ram_gb: 0,
      running_vm_count: 0,
    };
    current.used_vcpu += Number(vm.vcpu);
    current.used_ram_gb += Number(vm.ram_gb);
    current.running_vm_count += 1;
    runningByHost.set(vm.host_id, current);
  }

  return [...hosts]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((host) => {
      const physicalCpu = Number(host.physical_cpu);
      const virtualCpuLimit = Number(host.virtual_cpu_limit);
      const totalRamGb = Number(host.total_ram);
      const usage = runningByHost.get(host.id) || {
        used_vcpu: 0,
        used_ram_gb: 0,
        running_vm_count: 0,
      };

      const usedVcpu = usage.used_vcpu;
      const freeVcpu = Math.max(0, virtualCpuLimit - usedVcpu);
      const usedRamGb = roundTo(usage.used_ram_gb, 2);
      const freeRamGb = roundTo(Math.max(0, totalRamGb - usedRamGb), 2);
      const cpuUtilizationPct = virtualCpuLimit > 0 ? roundTo((usedVcpu / virtualCpuLimit) * 100, 2) : 0;
      const ramUtilizationPct = totalRamGb > 0 ? roundTo((usedRamGb / totalRamGb) * 100, 2) : 0;

      const totalVmCount = vms.filter(
        (vm) => vm.host_id === host.id && vm.status !== SYSTEM_CONFIG.VM_STATUSES.TERMINATED
      ).length;

      return {
        id: host.id,
        name: host.name,
        physical_cpu: physicalCpu,
        virtual_cpu_limit: virtualCpuLimit,
        cpu_overcommit_ratio: roundTo(virtualCpuLimit / physicalCpu, 2),
        used_vcpu: usedVcpu,
        free_vcpu: freeVcpu,
        total_ram_gb: totalRamGb,
        used_ram_gb: usedRamGb,
        free_ram_gb: freeRamGb,
        cpu_utilization_pct: cpuUtilizationPct,
        ram_utilization_pct: ramUtilizationPct,
        power_state: host.power_state,
        running_vm_count: usage.running_vm_count,
        assigned_vm_count: totalVmCount,
        created_at: host.created_at,
      };
    });
}

/**
 * Compute aggregate cluster resource summary across all hosts.
 */
export function calculateClusterSummary(hostMetrics = []) {
  const activeHosts = hostMetrics.filter(
    (h) => h.power_state === SYSTEM_CONFIG.HOST_POWER_STATES.ACTIVE
  );
  const poweredOffHosts = hostMetrics.length - activeHosts.length;

  const totalPhysicalCpu = hostMetrics.reduce((s, h) => s + h.physical_cpu, 0);
  const totalVirtualCpuLimit = hostMetrics.reduce((s, h) => s + h.virtual_cpu_limit, 0);
  const usedVcpu = hostMetrics.reduce((s, h) => s + h.used_vcpu, 0);
  const freeVcpu = activeHosts.reduce((s, h) => s + h.free_vcpu, 0);

  const totalRamGb = roundTo(hostMetrics.reduce((s, h) => s + h.total_ram_gb, 0), 2);
  const usedRamGb = roundTo(hostMetrics.reduce((s, h) => s + h.used_ram_gb, 0), 2);
  const freeRamGb = roundTo(activeHosts.reduce((s, h) => s + h.free_ram_gb, 0), 2);

  return {
    total_hosts: hostMetrics.length,
    active_hosts: activeHosts.length,
    powered_off_hosts: poweredOffHosts,
    total_physical_cpu: totalPhysicalCpu,
    total_virtual_cpu_limit: totalVirtualCpuLimit,
    used_vcpu: usedVcpu,
    free_vcpu: freeVcpu,
    cpu_utilization_pct:
      totalVirtualCpuLimit > 0 ? roundTo((usedVcpu / totalVirtualCpuLimit) * 100, 2) : 0,
    total_ram_gb: totalRamGb,
    used_ram_gb: usedRamGb,
    free_ram_gb: freeRamGb,
    ram_utilization_pct: totalRamGb > 0 ? roundTo((usedRamGb / totalRamGb) * 100, 2) : 0,
  };
}
