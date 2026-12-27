import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

import SYSTEM_CONFIG from '../config/systemConfig.js';
import {
  calculateClusterSummary,
  calculateHostMetrics,
  validateVmResourceRequest,
} from '../utils/resourceCalculator.js';
import { selectHost } from '../services/placementService.js';
import { createVmAtomic } from '../services/vmService.js';
import { createVmSchema } from '../controllers/vmController.js';
import { calculateTenantBilling, calculateVmBilling } from '../services/billingService.js';
import { planHostConsolidation } from '../services/consolidationService.js';
import { recommendVmConfig } from '../services/aiAssistantService.js';
import { ensureTenantAccess, isAdmin } from '../middleware/roleMiddleware.js';
import app from '../app.js';

function makeBaseHosts() {
  return ['host-01', 'host-02', 'host-03', 'host-04'].map((name, i) => ({
    id: `h-${i + 1}`,
    name,
    physical_cpu: SYSTEM_CONFIG.PHYSICAL_CPU_CORES_PER_HOST,
    virtual_cpu_limit: SYSTEM_CONFIG.VIRTUAL_CPU_CAPACITY_PER_HOST,
    total_ram: SYSTEM_CONFIG.PHYSICAL_RAM_GB_PER_HOST,
    power_state: 'Active',
    created_at: '2026-01-01T00:00:00Z',
  }));
}

test('System config enforces mandatory CloudPilot parameters', () => {
  assert.equal(SYSTEM_CONFIG.PHYSICAL_HOSTS, 4);
  assert.equal(SYSTEM_CONFIG.PHYSICAL_CPU_CORES_PER_HOST, 16);
  assert.equal(SYSTEM_CONFIG.CPU_OVERCOMMIT_RATIO, 1.5);
  assert.equal(SYSTEM_CONFIG.VIRTUAL_CPU_CAPACITY_PER_HOST, 24);
  assert.equal(SYSTEM_CONFIG.PHYSICAL_RAM_GB_PER_HOST, 32);
  assert.equal(SYSTEM_CONFIG.RAM_OVERCOMMIT_ALLOWED, false);
  assert.equal(SYSTEM_CONFIG.DEFAULT_PLACEMENT_POLICY, 'best_fit');
  assert.equal(SYSTEM_CONFIG.BILLING_RATES.CPU_PER_VCPU_HOUR, 3);
  assert.equal(SYSTEM_CONFIG.BILLING_RATES.RAM_PER_GB_HOUR, 0.5);
});

test('Host metrics count only Running VMs and release Stopped/Terminated resources', () => {
  const hosts = makeBaseHosts();
  const vms = [
    { id: 'vm-1', host_id: 'h-1', vcpu: 8, ram_gb: 12, status: 'Running' },
    { id: 'vm-2', host_id: 'h-1', vcpu: 4, ram_gb: 8, status: 'Stopped' },
    { id: 'vm-3', host_id: 'h-1', vcpu: 6, ram_gb: 10, status: 'Terminated' },
    { id: 'vm-4', host_id: 'h-2', vcpu: 24, ram_gb: 32, status: 'Running' },
  ];

  const metrics = calculateHostMetrics(hosts, vms);
  const h1 = metrics.find((h) => h.id === 'h-1');
  assert.equal(h1.used_vcpu, 8);
  assert.equal(h1.free_vcpu, 16);
  assert.equal(h1.used_ram_gb, 12);
  assert.equal(h1.free_ram_gb, 20);
  assert.equal(h1.running_vm_count, 1);

  const summary = calculateClusterSummary(metrics);
  assert.equal(summary.total_hosts, 4);
  assert.equal(summary.used_vcpu, 32);
  assert.equal(summary.total_virtual_cpu_limit, 96);
  assert.equal(summary.used_ram_gb, 44);
  assert.equal(summary.total_ram_gb, 128);
});

test('Best-Fit selects host minimizing normalized remaining capacity score', () => {
  const hosts = makeBaseHosts();
  const vms = [
    // host-01: 18/24 vCPU used (6 free), 24/32 RAM used (8 free)
    { id: 'v1', host_id: 'h-1', vcpu: 18, ram_gb: 24, status: 'Running' },
    // host-02: 4/24 vCPU used (20 free), 4/32 RAM used (28 free)
    { id: 'v2', host_id: 'h-2', vcpu: 4, ram_gb: 4, status: 'Running' },
  ];
  const metrics = calculateHostMetrics(hosts, vms);

  const result = selectHost(metrics, { vcpu: 4, ram_gb: 4 }, 'best_fit');
  assert.equal(result.host.name, 'host-01');
  // Score: (6-4)/24 + (8-4)/32 = 2/24 + 4/32 = 0.083333 + 0.125 = 0.208333
  assert.ok(Math.abs(result.score - (2 / 24 + 4 / 32)) < 1e-5);
});

test('Best-Fit breaks ties deterministically by ascending host name', () => {
  const metrics = calculateHostMetrics(makeBaseHosts(), []);
  const result = selectHost(metrics, { vcpu: 4, ram_gb: 8 }, 'best_fit');
  assert.equal(result.host.name, 'host-01');
});

test('First-Fit selects the first eligible host in configured order', () => {
  const hosts = makeBaseHosts();
  const vms = [
    { id: 'v1', host_id: 'h-1', vcpu: 18, ram_gb: 24, status: 'Running' },
    { id: 'v2', host_id: 'h-2', vcpu: 4, ram_gb: 4, status: 'Running' },
  ];
  const metrics = calculateHostMetrics(hosts, vms);

  // Even though host-01 is tighter (Best-Fit), First-Fit checks host-01 first; wait both fit 4vCPU/4GB so host-01 is first.
  const fitH1 = selectHost(metrics, { vcpu: 4, ram_gb: 4 }, 'first_fit');
  assert.equal(fitH1.host.name, 'host-01');

  // Request 8 vCPU / 8 GB: host-01 only has 6 vCPU free, so First-Fit must pick host-02 (even if host-03 is empty)
  const fitH2 = selectHost(metrics, { vcpu: 8, ram_gb: 8 }, 'first_fit');
  assert.equal(fitH2.host.name, 'host-02');
});

test('Insufficient RAM returns exact rejection message', () => {
  const hosts = makeBaseHosts();
  const vms = hosts.map((h) => ({
    id: `v-${h.id}`,
    host_id: h.id,
    vcpu: 4,
    ram_gb: 24, // only 8 GB RAM free on every host
    status: 'Running',
  }));
  const metrics = calculateHostMetrics(hosts, vms);
  const result = selectHost(metrics, { vcpu: 2, ram_gb: 12 }, 'best_fit');

  assert.equal(result.host, null);
  assert.equal(result.reason, 'No host has 12 GB free RAM.');
});

test('Insufficient vCPU returns specific rejection message', () => {
  const hosts = makeBaseHosts();
  const vms = hosts.map((h) => ({
    id: `v-${h.id}`,
    host_id: h.id,
    vcpu: 20, // only 4 vCPU free on every host
    ram_gb: 4,
    status: 'Running',
  }));
  const metrics = calculateHostMetrics(hosts, vms);
  const result = selectHost(metrics, { vcpu: 8, ram_gb: 4 }, 'best_fit');

  assert.equal(result.host, null);
  assert.equal(result.reason, 'No host has 8 free vCPU.');
});

test('Powered Off hosts are excluded from placement with helpful error message', () => {
  const hosts = makeBaseHosts();
  hosts.forEach((h, i) => {
    if (i > 0) h.power_state = 'Powered Off';
  });
  const vms = [{ id: 'v1', host_id: 'h-1', vcpu: 22, ram_gb: 28, status: 'Running' }];
  const metrics = calculateHostMetrics(hosts, vms);
  const result = selectHost(metrics, { vcpu: 4, ram_gb: 8 }, 'best_fit');

  assert.equal(result.host, null);
  assert.match(result.reason, /Powered Off/);
});

test('Billing calculates exact CPU & RAM charges across multiple Running periods', () => {
  const vm = {
    id: 'vm-bill-1',
    name: 'api-node',
    tenant_id: 't-1',
    vcpu: 4,
    ram_gb: 8,
    os_image: 'Ubuntu Server',
    status: 'Stopped',
  };

  // Period 1: 10:00-12:00 (2h), Period 2: 14:00-17:00 (3h) => Total 5h
  const events = [
    { vm_id: 'vm-bill-1', event_type: 'VM_CREATED', new_status: 'Running', created_at: '2026-12-26T10:00:00Z' },
    { vm_id: 'vm-bill-1', event_type: 'VM_STOPPED', new_status: 'Stopped', created_at: '2026-12-26T12:00:00Z' },
    { vm_id: 'vm-bill-1', event_type: 'VM_STARTED', new_status: 'Running', created_at: '2026-12-26T14:00:00Z' },
    { vm_id: 'vm-bill-1', event_type: 'VM_STOPPED', new_status: 'Stopped', created_at: '2026-12-26T17:00:00Z' },
  ];

  const bill = calculateVmBilling(vm, events, new Date('2026-12-26T20:00:00Z'));
  assert.equal(bill.period_count, 2);
  assert.equal(bill.running_hours, 5);
  assert.equal(bill.cpu_charge, 60); // 4 * 5 * 3 = 60
  assert.equal(bill.ram_charge, 20); // 8 * 5 * 0.5 = 20
  assert.equal(bill.total_charge, 80);
});

test('Migration never interrupts or double-counts Running billing periods', () => {
  const vm = {
    id: 'vm-mig-1',
    name: 'worker-1',
    tenant_id: 't-1',
    vcpu: 2,
    ram_gb: 4,
    os_image: 'Debian',
    status: 'Running',
  };

  const events = [
    { vm_id: 'vm-mig-1', event_type: 'VM_CREATED', new_status: 'Running', created_at: '2026-12-26T10:00:00Z' },
    { vm_id: 'vm-mig-1', event_type: 'VM_MIGRATED', new_status: 'Running', created_at: '2026-12-26T11:00:00Z' },
    { vm_id: 'vm-mig-1', event_type: 'VM_MIGRATED', new_status: 'Running', created_at: '2026-12-26T12:00:00Z' },
  ];

  const bill = calculateVmBilling(vm, events, new Date('2026-12-26T13:30:00Z'));
  assert.equal(bill.period_count, 1);
  assert.equal(bill.running_hours, 3.5);
  assert.equal(bill.cpu_charge, 21); // 2 * 3.5 * 3 = 21
  assert.equal(bill.ram_charge, 7); // 4 * 3.5 * 0.5 = 7
  assert.equal(bill.total_charge, 28);
});

test('Terminated VM retains past Running period billing and stops accruing charges', () => {
  const tenant = { id: 't-1', name: 'Alpha Labs' };
  const vms = [
    { id: 'vm-t', name: 'temp-job', tenant_id: 't-1', vcpu: 2, ram_gb: 4, os_image: 'Ubuntu Server', status: 'Terminated' },
  ];
  const events = [
    { vm_id: 'vm-t', tenant_id: 't-1', event_type: 'VM_CREATED', new_status: 'Running', created_at: '2026-12-26T08:00:00Z' },
    { vm_id: 'vm-t', tenant_id: 't-1', event_type: 'VM_TERMINATED', new_status: 'Terminated', created_at: '2026-12-26T09:30:00Z' },
  ];

  const tenantBill = calculateTenantBilling(tenant, vms, events, new Date('2026-12-26T18:00:00Z'));
  assert.equal(tenantBill.summary.total_running_hours, 1.5);
  assert.equal(tenantBill.summary.total_cpu_charge, 9);
  assert.equal(tenantBill.summary.total_ram_charge, 3);
  assert.equal(tenantBill.summary.total_bill, 12);
});

test('Host consolidation packs VMs tightly and computes simulated energy savings', () => {
  const hosts = makeBaseHosts();
  const vms = [
    { id: 'v1', name: 'a', host_id: 'h-1', vcpu: 4, ram_gb: 8, status: 'Running' },
    { id: 'v2', name: 'b', host_id: 'h-2', vcpu: 4, ram_gb: 8, status: 'Running' },
    { id: 'v3', name: 'c', host_id: 'h-3', vcpu: 4, ram_gb: 8, status: 'Running' },
    { id: 'v4', name: 'd', host_id: 'h-4', vcpu: 4, ram_gb: 8, status: 'Running' },
  ];

  const plan = planHostConsolidation(hosts, vms);
  // 4×4=16 vCPU <= 24 and 4×8=32 GB <= 32 GB, so all 4 VMs pack onto host-01!
  assert.equal(plan.summary.active_hosts_after, 1);
  assert.equal(plan.hosts_to_keep_active.length, 1);
  assert.equal(plan.hosts_to_power_off.length, 3);
  assert.equal(plan.summary.energy_simulation.watts_saved, 750);
  assert.equal(plan.summary.energy_simulation.kwh_per_day_saved, 18);
});

test('AI sizing advisor produces valid specs within host limits', () => {
  const rec = recommendVmConfig('A Linux machine for a Python lab of 40 students');
  assert.equal(rec.os_image, 'Ubuntu Server');
  assert.equal(rec.vcpu, 4);
  assert.equal(rec.ram_gb, 8);
  assert.ok(rec.estimated_hourly_cost_inr === 16);

  const winRec = recommendVmConfig('Tiny Windows Server test box');
  assert.equal(winRec.os_image, 'Windows Server');
  assert.ok(winRec.vcpu >= 2 && winRec.ram_gb >= 4);
});

test('Tenant isolation & admin role helper checks enforce strict boundaries', () => {
  const adminUser = { id: 'u-admin', role: 'admin', tenant_id: null };
  const tenantA = { id: 'u-a', role: 'tenant', tenant_id: 'tenant-a' };

  assert.equal(isAdmin(adminUser), true);
  assert.equal(isAdmin(tenantA), false);

  assert.equal(ensureTenantAccess(adminUser, 'tenant-a'), true);
  assert.equal(ensureTenantAccess(adminUser, 'tenant-b'), true);
  assert.equal(ensureTenantAccess(tenantA, 'tenant-a'), true);
  assert.equal(ensureTenantAccess(tenantA, 'tenant-b'), false);
});

test('GET /health returns exact required JSON shape', async () => {
  const res = await request(app).get('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.problem, 1);
  assert.equal(typeof res.body.roll_no, 'string');
  assert.equal(typeof res.body.commit, 'string');
});

test('Protected endpoints reject unauthenticated requests with 401', async () => {
  const endpoints = [
    ['get', '/api/hosts'],
    ['get', '/api/vms'],
    ['post', '/api/vms'],
    ['patch', '/api/vms/00000000-0000-0000-0000-000000000001'],
    ['get', '/api/tenants/00000000-0000-0000-0000-000000000001/bill'],
    ['delete', '/api/tenants/00000000-0000-0000-0000-000000000001'],
    ['get', '/api/events'],
    ['patch', '/api/settings/placement'],
  ];

  for (const [method, path] of endpoints) {
    const res = await request(app)[method](path);
    assert.equal(res.status, 401, `Expected 401 for ${method.toUpperCase()} ${path}, got ${res.status}`);
  }
});

test('Unknown route returns 404 JSON', async () => {
  const res = await request(app).get('/api/does-not-exist');
  assert.equal(res.status, 404);
  assert.equal(res.body.success, false);
  assert.equal(res.body.code, 'ROUTE_NOT_FOUND');
});

test('validateVmResourceRequest rejects requests exceeding 24 vCPU or 32 GB RAM without capping', () => {
  const ram33 = validateVmResourceRequest({ vcpu: 4, ram_gb: 33 });
  assert.equal(ram33.valid, false);
  assert.equal(ram33.code, 'EXCEEDS_MAX_HOST_CAPACITY');
  assert.match(ram33.error, /33 GB RAM exceeds maximum host capacity \(32 GB RAM\)/);

  const ram64 = validateVmResourceRequest({ vcpu: 2, ram_gb: 64 });
  assert.equal(ram64.valid, false);
  assert.equal(ram64.code, 'EXCEEDS_MAX_HOST_CAPACITY');
  assert.match(ram64.error, /64 GB RAM/);

  const cpu25 = validateVmResourceRequest({ vcpu: 25, ram_gb: 8 });
  assert.equal(cpu25.valid, false);
  assert.equal(cpu25.code, 'EXCEEDS_MAX_HOST_CAPACITY');
  assert.match(cpu25.error, /25 vCPU exceeds maximum host capacity \(24 vCPU\)/);

  // Edge invalid inputs
  assert.equal(validateVmResourceRequest({ vcpu: 0, ram_gb: 4 }).valid, false);
  assert.equal(validateVmResourceRequest({ vcpu: -2, ram_gb: 4 }).valid, false);
  assert.equal(validateVmResourceRequest({ vcpu: 2.5, ram_gb: 4 }).valid, false);
  assert.equal(validateVmResourceRequest({ vcpu: 2, ram_gb: 0 }).valid, false);
  assert.equal(validateVmResourceRequest({ vcpu: 2, ram_gb: -8 }).valid, false);
  assert.equal(validateVmResourceRequest({ vcpu: '', ram_gb: 4 }).valid, false);
  assert.equal(validateVmResourceRequest({ vcpu: 2, ram_gb: '' }).valid, false);
  assert.equal(validateVmResourceRequest({ vcpu: NaN, ram_gb: 4 }).valid, false);
  assert.equal(validateVmResourceRequest({ vcpu: 2, ram_gb: Infinity }).valid, false);
  assert.equal(validateVmResourceRequest({ vcpu: null, ram_gb: 4 }).valid, false);
  assert.equal(validateVmResourceRequest({ vcpu: 2, ram_gb: true }).valid, false);

  // Exact valid boundary values are preserved unmodified
  const maxValid = validateVmResourceRequest({ vcpu: 24, ram_gb: 32 });
  assert.deepEqual(maxValid, { valid: true, vcpu: 24, ram_gb: 32 });
});

test('createVmSchema rejects 33 GB RAM and 25 vCPU requests at controller validation layer', () => {
  const basePayload = { name: 'big-vm', os_image: 'Ubuntu Server' };

  const resRam33 = createVmSchema.safeParse({ ...basePayload, vcpu: 4, ram_gb: 33 });
  assert.equal(resRam33.success, false);
  assert.match(resRam33.error.errors[0].message, /32 GB RAM/);

  const resRamString33 = createVmSchema.safeParse({ ...basePayload, vcpu: '4', ram_gb: '33' });
  assert.equal(resRamString33.success, false);

  const resCpu25 = createVmSchema.safeParse({ ...basePayload, vcpu: 25, ram_gb: 8 });
  assert.equal(resCpu25.success, false);
  assert.match(resCpu25.error.errors[0].message, /24 vCPU/);

  const resEmptyRam = createVmSchema.safeParse({ ...basePayload, vcpu: 2, ram_gb: '' });
  assert.equal(resEmptyRam.success, false);

  const resFloatCpu = createVmSchema.safeParse({ ...basePayload, vcpu: 2.5, ram_gb: 4 });
  assert.equal(resFloatCpu.success, false);

  // Valid maximum VM passes unmodified (never reduced)
  const resValid = createVmSchema.safeParse({ ...basePayload, vcpu: 24, ram_gb: 32 });
  assert.equal(resValid.success, true);
  assert.equal(resValid.data.vcpu, 24);
  assert.equal(resValid.data.ram_gb, 32);
});

test('createVmAtomic rejects 33 GB RAM and 25 vCPU with HTTP 400 before touching database', async () => {
  await assert.rejects(
    () =>
      createVmAtomic({
        name: 'oversized-ram-vm',
        tenantId: '00000000-0000-0000-0000-000000000001',
        actorId: '00000000-0000-0000-0000-000000000002',
        vcpu: 4,
        ramGb: 33,
        osImage: 'Ubuntu Server',
      }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.equal(err.code, 'EXCEEDS_MAX_HOST_CAPACITY');
      assert.match(err.message, /33 GB RAM exceeds maximum host capacity \(32 GB RAM\)/);
      return true;
    }
  );

  await assert.rejects(
    () =>
      createVmAtomic({
        name: 'oversized-cpu-vm',
        tenantId: '00000000-0000-0000-0000-000000000001',
        actorId: '00000000-0000-0000-0000-000000000002',
        vcpu: 25,
        ramGb: 8,
        osImage: 'Ubuntu Server',
      }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.equal(err.code, 'EXCEEDS_MAX_HOST_CAPACITY');
      assert.match(err.message, /25 vCPU exceeds maximum host capacity \(24 vCPU\)/);
      return true;
    }
  );
});

test('Placement engine rejects oversized requests immediately and allows valid 32 GB / 24 vCPU fit', () => {
  const metrics = calculateHostMetrics(makeBaseHosts(), []);

  const oversizedRam = selectHost(metrics, { vcpu: 4, ram_gb: 33 }, 'best_fit');
  assert.equal(oversizedRam.host, null);
  assert.equal(oversizedRam.code, 'EXCEEDS_MAX_HOST_CAPACITY');
  assert.match(oversizedRam.reason, /33 GB RAM exceeds maximum host capacity \(32 GB RAM\)/);

  const oversizedCpu = selectHost(metrics, { vcpu: 25, ram_gb: 4 }, 'first_fit');
  assert.equal(oversizedCpu.host, null);
  assert.equal(oversizedCpu.code, 'EXCEEDS_MAX_HOST_CAPACITY');
  assert.match(oversizedCpu.reason, /25 vCPU exceeds maximum host capacity \(24 vCPU\)/);

  const exactBestFit = selectHost(metrics, { vcpu: 24, ram_gb: 32 }, 'best_fit');
  assert.equal(exactBestFit.host.name, 'host-01');
  assert.equal(exactBestFit.score, 0);

  const exactFirstFit = selectHost(metrics, { vcpu: 24, ram_gb: 32 }, 'first_fit');
  assert.equal(exactFirstFit.host.name, 'host-01');
});
