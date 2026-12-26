import SYSTEM_CONFIG from '../config/systemConfig.js';
import { getSupabaseAdmin } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { roundTo } from '../utils/resourceCalculator.js';
import { migrateVm } from './migrationService.js';

/**
 * Pure First-Fit Decreasing (FFD) bin-packing planner for host consolidation.
 * Packs Running VMs onto the minimum number of hosts while respecting
 * vCPU (24 max) and RAM (32 GB max, zero overcommit) limits.
 */
export function planHostConsolidation(hosts = [], vms = []) {
  const orderedHosts = [...hosts].sort((a, b) => a.name.localeCompare(b.name));
  const runningVms = vms
    .filter((vm) => vm.status === SYSTEM_CONFIG.VM_STATUSES.RUNNING)
    .sort((a, b) => {
      // Largest normalized resource demand first (RAM weight + CPU weight)
      const aWeight = Number(a.ram_gb) / SYSTEM_CONFIG.PHYSICAL_RAM_GB_PER_HOST + Number(a.vcpu) / SYSTEM_CONFIG.VIRTUAL_CPU_CAPACITY_PER_HOST;
      const bWeight = Number(b.ram_gb) / SYSTEM_CONFIG.PHYSICAL_RAM_GB_PER_HOST + Number(b.vcpu) / SYSTEM_CONFIG.VIRTUAL_CPU_CAPACITY_PER_HOST;
      return bWeight - aWeight;
    });

  // Track simulated remaining capacity per host
  const bins = orderedHosts.map((h) => ({
    host: h,
    usedVcpu: 0,
    usedRam: 0,
    vms: [],
  }));

  for (const vm of runningVms) {
    const vcpu = Number(vm.vcpu);
    const ram = Number(vm.ram_gb);

    // Prefer first bin (ordered by name) that fits
    let targetBin = bins.find(
      (b) =>
        b.usedVcpu + vcpu <= Number(b.host.virtual_cpu_limit) &&
        b.usedRam + ram <= Number(b.host.total_ram)
    );

    // Fallback: should not happen if current state is valid, keep VM on original host
    if (!targetBin) {
      targetBin = bins.find((b) => b.host.id === vm.host_id);
    }

    if (targetBin) {
      targetBin.usedVcpu += vcpu;
      targetBin.usedRam += ram;
      targetBin.vms.push(vm);
    }
  }

  const migrations = [];
  const hostsToPowerOff = [];
  const hostsToKeepActive = [];

  for (const bin of bins) {
    if (bin.vms.length > 0) {
      hostsToKeepActive.push(bin.host);
    } else {
      hostsToPowerOff.push(bin.host);
    }

    for (const vm of bin.vms) {
      if (vm.host_id !== bin.host.id) {
        migrations.push({
          vm_id: vm.id,
          vm_name: vm.name,
          source_host_id: vm.host_id,
          target_host_id: bin.host.id,
          target_host_name: bin.host.name,
          vcpu: Number(vm.vcpu),
          ram_gb: Number(vm.ram_gb),
        });
      }
    }
  }

  const poweredOffCount = hostsToPowerOff.length;
  const previouslyActiveCount = orderedHosts.filter(
    (h) => h.power_state === SYSTEM_CONFIG.HOST_POWER_STATES.ACTIVE
  ).length;
  const newlyPoweredOff = hostsToPowerOff.filter(
    (h) => h.power_state === SYSTEM_CONFIG.HOST_POWER_STATES.ACTIVE
  ).length;

  const wattsSaved = poweredOffCount * SYSTEM_CONFIG.ENERGY_SIMULATION.WATTS_PER_ACTIVE_HOST;
  const kwhPerDaySaved = roundTo(
    (wattsSaved / 1000) * SYSTEM_CONFIG.ENERGY_SIMULATION.HOURS_PER_DAY,
    2
  );
  const co2KgPerDaySaved = roundTo(
    kwhPerDaySaved * SYSTEM_CONFIG.ENERGY_SIMULATION.CO2_KG_PER_KWH,
    2
  );

  return {
    migrations,
    hosts_to_keep_active: hostsToKeepActive.map((h) => ({ id: h.id, name: h.name })),
    hosts_to_power_off: hostsToPowerOff.map((h) => ({ id: h.id, name: h.name })),
    summary: {
      total_hosts: orderedHosts.length,
      previously_active_hosts: previouslyActiveCount,
      active_hosts_after: hostsToKeepActive.length,
      hosts_powered_off_total: poweredOffCount,
      hosts_newly_powered_off: newlyPoweredOff,
      planned_migrations: migrations.length,
      energy_simulation: {
        watts_per_host_assumption: SYSTEM_CONFIG.ENERGY_SIMULATION.WATTS_PER_ACTIVE_HOST,
        watts_saved: wattsSaved,
        kwh_per_day_saved: kwhPerDaySaved,
        co2_kg_per_day_saved: co2KgPerDaySaved,
        disclaimer: 'Simulated estimate assuming 250W baseline draw per active host and 0.82 kg CO2/kWh.',
      },
    },
  };
}

/**
 * Executes host consolidation atomically per VM migration (activating target hosts first,
 * migrating VMs, and powering off empty hosts).
 */
export async function executeHostConsolidation(actorId) {
  const supabase = getSupabaseAdmin();

  const [{ data: hosts, error: hErr }, { data: vms, error: vErr }] = await Promise.all([
    supabase.from('hosts').select('*').order('name', { ascending: true }),
    supabase.from('vms').select('*'),
  ]);

  if (hErr) throw new AppError(`Failed to fetch hosts: ${hErr.message}`, 500, 'DB_ERROR');
  if (vErr) throw new AppError(`Failed to fetch VMs: ${vErr.message}`, 500, 'DB_ERROR');

  const plan = planHostConsolidation(hosts || [], vms || []);

  // Ensure every target host that will receive VMs is Active first
  for (const h of plan.hosts_to_keep_active) {
    await supabase
      .from('hosts')
      .update({ power_state: SYSTEM_CONFIG.HOST_POWER_STATES.ACTIVE })
      .eq('id', h.id);
  }

  // Note: multi-hop swaps could temporarily fill a destination host;
  // execute up to 2 passes so freed space on earlier hosts becomes available.
  const pending = [...plan.migrations];
  const executed = [];
  const skipped = [];

  for (let pass = 0; pass < 3 && pending.length > 0; pass++) {
    let movedThisPass = 0;
    for (let i = pending.length - 1; i >= 0; i--) {
      const m = pending[i];
      try {
        await migrateVm(m.vm_id, m.target_host_id, actorId, 'host_consolidation');
        executed.push(m);
        pending.splice(i, 1);
        movedThisPass++;
      } catch (err) {
        if (pass === 2) {
          skipped.push({ ...m, reason: err.message });
        }
      }
    }
    if (movedThisPass === 0 && pass < 2) break;
  }

  // Re-check actual Running VMs per host before powering any host off
  const { data: currentVms } = await supabase
    .from('vms')
    .select('host_id, status')
    .eq('status', SYSTEM_CONFIG.VM_STATUSES.RUNNING);

  const busyHostIds = new Set((currentVms || []).map((v) => v.host_id));
  const poweredOffHosts = [];

  for (const host of hosts || []) {
    if (!busyHostIds.has(host.id)) {
      await supabase
        .from('hosts')
        .update({ power_state: SYSTEM_CONFIG.HOST_POWER_STATES.POWERED_OFF })
        .eq('id', host.id);
      poweredOffHosts.push({ id: host.id, name: host.name });
    }
  }

  // Log consolidation summary event against the first VM or tenant if available
  const { data: sampleVm } = await supabase
    .from('vms')
    .select('id, tenant_id')
    .limit(1)
    .maybeSingle();

  if (sampleVm) {
    await supabase.from('vm_events').insert({
      vm_id: sampleVm.id,
      tenant_id: sampleVm.tenant_id,
      actor_id: actorId,
      event_type: SYSTEM_CONFIG.EVENT_TYPES.HOST_CONSOLIDATED,
      metadata: {
        migrations_executed: executed.length,
        migrations_skipped: skipped.length,
        powered_off_hosts: poweredOffHosts.map((h) => h.name),
        energy_simulation: plan.summary.energy_simulation,
      },
    });
  }

  await supabase.rpc('record_host_snapshots');

  const wattsSaved = poweredOffHosts.length * SYSTEM_CONFIG.ENERGY_SIMULATION.WATTS_PER_ACTIVE_HOST;
  const kwhPerDaySaved = roundTo(
    (wattsSaved / 1000) * SYSTEM_CONFIG.ENERGY_SIMULATION.HOURS_PER_DAY,
    2
  );
  const co2KgPerDaySaved = roundTo(
    kwhPerDaySaved * SYSTEM_CONFIG.ENERGY_SIMULATION.CO2_KG_PER_KWH,
    2
  );

  return {
    executed_migrations: executed,
    skipped_migrations: skipped,
    powered_off_hosts: poweredOffHosts,
    active_hosts_remaining: (hosts || []).length - poweredOffHosts.length,
    energy_simulation: {
      watts_per_host_assumption: SYSTEM_CONFIG.ENERGY_SIMULATION.WATTS_PER_ACTIVE_HOST,
      watts_saved: wattsSaved,
      kwh_per_day_saved: kwhPerDaySaved,
      co2_kg_per_day_saved: co2KgPerDaySaved,
      disclaimer: 'Simulated estimate assuming 250W baseline draw per active host and 0.82 kg CO2/kWh.',
    },
  };
}
