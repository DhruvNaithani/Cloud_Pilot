import SYSTEM_CONFIG from '../config/systemConfig.js';
import { getSupabaseAdmin } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { roundTo } from '../utils/resourceCalculator.js';

const MS_PER_HOUR = 1000 * 60 * 60;

/**
 * Pure event-sourced billing calculator for a single VM.
 * Computes charges strictly from actual Running periods using UTC timestamps.
 *
 * Rules:
 * - Period opens on VM_CREATED (when new_status is 'Running') or VM_STARTED.
 * - Period closes on VM_STOPPED or VM_TERMINATED.
 * - VM_MIGRATED NEVER closes, opens, or double-counts a running period!
 * - If a VM is currently Running when billed, its open period extends to `nowIso`.
 * - Terminated VMs only pay for their past Running periods.
 * - Stopped VMs do not accumulate charges while Stopped.
 */
export function calculateVmBilling(vm, vmEvents = [], now = new Date()) {
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();

  const sortedEvents = [...vmEvents]
    .filter((e) => e.vm_id === vm.id)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  const periods = [];
  let openStartMs = null;
  let openStartIso = null;

  for (const event of sortedEvents) {
    const eventTimeMs = new Date(event.created_at).getTime();
    if (Number.isNaN(eventTimeMs) || eventTimeMs > nowMs) continue;

    if (
      (event.event_type === SYSTEM_CONFIG.EVENT_TYPES.VM_CREATED &&
        event.new_status === SYSTEM_CONFIG.VM_STATUSES.RUNNING) ||
      event.event_type === SYSTEM_CONFIG.EVENT_TYPES.VM_STARTED
    ) {
      // Idempotent guard: never open a second overlapping period if already open
      if (openStartMs === null) {
        openStartMs = eventTimeMs;
        openStartIso = new Date(eventTimeMs).toISOString();
      }
    } else if (
      event.event_type === SYSTEM_CONFIG.EVENT_TYPES.VM_STOPPED ||
      event.event_type === SYSTEM_CONFIG.EVENT_TYPES.VM_TERMINATED
    ) {
      if (openStartMs !== null) {
        const endMs = Math.max(openStartMs, eventTimeMs);
        const durationHours = (endMs - openStartMs) / MS_PER_HOUR;
        periods.push({
          start_at: openStartIso,
          end_at: new Date(endMs).toISOString(),
          is_active: false,
          duration_hours: roundTo(durationHours, 6),
        });
        openStartMs = null;
        openStartIso = null;
      }
    }
    // VM_MIGRATED, VM_RESTART_FAILED, etc. intentionally do NOT alter running period state
  }

  // If VM has an active open Running period (and is still Running), bill up to `now`
  if (openStartMs !== null && vm.status === SYSTEM_CONFIG.VM_STATUSES.RUNNING) {
    const endMs = Math.max(openStartMs, nowMs);
    const durationHours = (endMs - openStartMs) / MS_PER_HOUR;
    periods.push({
      start_at: openStartIso,
      end_at: new Date(endMs).toISOString(),
      is_active: true,
      duration_hours: roundTo(durationHours, 6),
    });
  }

  const totalRunningHoursRaw = periods.reduce((sum, p) => sum + p.duration_hours, 0);
  const vcpu = Number(vm.vcpu);
  const ramGb = Number(vm.ram_gb);

  const cpuCharge = roundTo(
    vcpu * totalRunningHoursRaw * SYSTEM_CONFIG.BILLING_RATES.CPU_PER_VCPU_HOUR,
    4
  );
  const ramCharge = roundTo(
    ramGb * totalRunningHoursRaw * SYSTEM_CONFIG.BILLING_RATES.RAM_PER_GB_HOUR,
    4
  );
  const totalCharge = roundTo(cpuCharge + ramCharge, 2);

  return {
    vm_id: vm.id,
    vm_name: vm.name,
    tenant_id: vm.tenant_id,
    status: vm.status,
    vcpu,
    ram_gb: ramGb,
    os_image: vm.os_image,
    running_hours: roundTo(totalRunningHoursRaw, 4),
    period_count: periods.length,
    running_periods: periods,
    cpu_charge: roundTo(cpuCharge, 2),
    ram_charge: roundTo(ramCharge, 2),
    total_charge: totalCharge,
  };
}

/**
 * Compute full billing summary for a tenant across all of its VMs (including Terminated).
 */
export function calculateTenantBilling(tenant, vms = [], events = [], now = new Date()) {
  const vmBreakdowns = vms
    .filter((vm) => vm.tenant_id === tenant.id)
    .map((vm) => calculateVmBilling(vm, events, now));

  const totalRunningHours = roundTo(
    vmBreakdowns.reduce((sum, v) => sum + v.running_hours, 0),
    4
  );
  const totalCpuCharge = roundTo(
    vmBreakdowns.reduce((sum, v) => sum + v.cpu_charge, 0),
    2
  );
  const totalRamCharge = roundTo(
    vmBreakdowns.reduce((sum, v) => sum + v.ram_charge, 0),
    2
  );
  const totalBill = roundTo(totalCpuCharge + totalRamCharge, 2);

  return {
    tenant_id: tenant.id,
    tenant_name: tenant.name,
    currency: SYSTEM_CONFIG.BILLING_RATES.CURRENCY,
    currency_symbol: SYSTEM_CONFIG.BILLING_RATES.CURRENCY_SYMBOL,
    rates: {
      cpu_per_vcpu_hour: SYSTEM_CONFIG.BILLING_RATES.CPU_PER_VCPU_HOUR,
      ram_per_gb_hour: SYSTEM_CONFIG.BILLING_RATES.RAM_PER_GB_HOUR,
    },
    generated_at: (now instanceof Date ? now : new Date(now)).toISOString(),
    summary: {
      vm_count: vmBreakdowns.length,
      running_vm_count: vmBreakdowns.filter((v) => v.status === SYSTEM_CONFIG.VM_STATUSES.RUNNING)
        .length,
      stopped_vm_count: vmBreakdowns.filter((v) => v.status === SYSTEM_CONFIG.VM_STATUSES.STOPPED)
        .length,
      terminated_vm_count: vmBreakdowns.filter(
        (v) => v.status === SYSTEM_CONFIG.VM_STATUSES.TERMINATED
      ).length,
      total_running_hours: totalRunningHours,
      total_cpu_charge: totalCpuCharge,
      total_ram_charge: totalRamCharge,
      total_bill: totalBill,
    },
    vms: vmBreakdowns.sort((a, b) => b.total_charge - a.total_charge),
  };
}

/**
 * Fetch authoritative billing data from Supabase for a given tenant.
 */
export async function getTenantBillFromDb(tenantId) {
  const supabase = getSupabaseAdmin();

  const [{ data: tenant, error: tErr }, { data: vms, error: vErr }, { data: events, error: eErr }] =
    await Promise.all([
      supabase.from('tenants').select('id, name').eq('id', tenantId).maybeSingle(),
      supabase
        .from('vms')
        .select('id, name, tenant_id, host_id, vcpu, ram_gb, os_image, status, created_at')
        .eq('tenant_id', tenantId),
      supabase
        .from('vm_events')
        .select('id, vm_id, tenant_id, event_type, previous_status, new_status, created_at')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: true }),
    ]);

  if (tErr) throw new AppError(`Failed to fetch tenant: ${tErr.message}`, 500, 'DB_ERROR');
  if (!tenant) throw new AppError('Tenant not found.', 404, 'NOT_FOUND');
  if (vErr) throw new AppError(`Failed to fetch VMs for billing: ${vErr.message}`, 500, 'DB_ERROR');
  if (eErr) throw new AppError(`Failed to fetch VM events for billing: ${eErr.message}`, 500, 'DB_ERROR');

  return calculateTenantBilling(tenant, vms || [], events || [], new Date());
}
