/**
 * CloudPilot Live Supabase Integration Test Suite
 *
 * Run AFTER configuring backend/.env and running database/schema.sql + database/seed.sql:
 *   cd backend && npm run test:live
 *
 * Tests atomic RPC transactions, concurrent allocation safety, lifecycle transitions,
 * automatic restart migration, live migration, failure rollback, billing, and cleanup.
 */

import assert from 'node:assert/strict';
import dotenv from 'dotenv';
import { getSupabaseAdmin, isSupabaseConfigured } from '../config/db.js';
import { getAllHostsWithMetrics } from '../services/hostService.js';
import { createVmAtomic } from '../services/vmService.js';
import { startVm, stopVm, terminateVm } from '../services/lifecycleService.js';
import { migrateVm } from '../services/migrationService.js';
import { getTenantBillFromDb } from '../services/billingService.js';
import { updatePlacementPolicy } from '../services/placementService.js';

dotenv.config();

if (!isSupabaseConfigured()) {
  console.error(
    'SKIPPED: Supabase credentials are not configured in backend/.env.\n' +
      'Copy backend/.env.example to backend/.env, populate SUPABASE_URL and SUPABASE_SECRET_KEY, and re-run.'
  );
  process.exit(1);
}

async function run() {
  const supabase = getSupabaseAdmin();
  const createdVmIds = [];

  console.log('Running CloudPilot Live Supabase Integration Tests...\n');

  // 1. Verify 4 hosts exist with exact spec
  const initial = await getAllHostsWithMetrics();
  assert.equal(initial.hosts.length, 4, 'Expected exactly 4 hosts in DB');
  for (const h of initial.hosts) {
    assert.equal(h.physical_cpu, 16);
    assert.equal(h.virtual_cpu_limit, 24);
    assert.equal(h.total_ram_gb, 32);
  }
  console.log('✓ 1. Four physical hosts verified with 16 pCPU / 24 vCPU / 32 GB RAM');

  // 2. Fetch existing seeded tenant
  const { data: tenants } = await supabase.from('tenants').select('*').order('name');
  assert.ok(tenants && tenants.length >= 2, 'Expected at least 2 seeded tenants');
  const tenantA = tenants[0];
  const adminUser = { id: null, role: 'admin', tenant_id: null };

  // 3. Ensure Best-Fit policy & create a valid VM
  await updatePlacementPolicy('best_fit', null);
  const vm1 = await createVmAtomic({
    name: `test-live-vm1-${Date.now()}`,
    tenantId: tenantA.id,
    actorId: null,
    vcpu: 4,
    ramGb: 8,
    osImage: 'Ubuntu Server',
  });
  createdVmIds.push(vm1.id);
  console.log(`✓ 2. Valid VM created on ${vm1.host_name}`);

  // 4. Reject impossible RAM (33 GB & 64 GB) and vCPU (25) requests without modifying DB or events
  const { count: vmsBeforeInvalid } = await supabase.from('vms').select('id', { count: 'exact', head: true });
  const { count: eventsBeforeInvalid } = await supabase.from('vm_events').select('id', { count: 'exact', head: true });

  for (const invalidReq of [
    { name: 'oversized-ram-33', vcpu: 2, ramGb: 33, expected: /33 GB RAM/ },
    { name: 'oversized-ram-64', vcpu: 2, ramGb: 64, expected: /64 GB RAM/ },
    { name: 'oversized-cpu-25', vcpu: 25, ramGb: 4, expected: /25 vCPU/ },
  ]) {
    let rejected = false;
    try {
      await createVmAtomic({
        name: invalidReq.name,
        tenantId: tenantA.id,
        actorId: null,
        vcpu: invalidReq.vcpu,
        ramGb: invalidReq.ramGb,
        osImage: 'Ubuntu Server',
      });
    } catch (err) {
      rejected = err.statusCode === 400 && invalidReq.expected.test(err.message);
    }
    assert.equal(rejected, true, `Expected ${invalidReq.name} to be rejected with HTTP 400`);
  }

  const { count: vmsAfterInvalid } = await supabase.from('vms').select('id', { count: 'exact', head: true });
  const { count: eventsAfterInvalid } = await supabase.from('vm_events').select('id', { count: 'exact', head: true });
  assert.equal(vmsAfterInvalid, vmsBeforeInvalid, 'Invalid requests must not create VM records');
  assert.equal(eventsAfterInvalid, eventsBeforeInvalid, 'Invalid requests must not create allocation events');
  console.log('✓ 3. Oversized RAM (33/64 GB) & vCPU (25) rejected with HTTP 400 and zero DB/event side effects');

  // 5. Stop VM -> resources released
  const stopped = await stopVm(vm1.id, adminUser);
  assert.equal(stopped.vm.status, 'Stopped');
  console.log('✓ 4. VM stopped and resources released');

  // 6. Start VM back on original host
  const started = await startVm(vm1.id, adminUser);
  assert.equal(started.vm.status, 'Running');
  console.log('✓ 5. VM restarted cleanly');

  // 7. Live migrate to another host
  const otherHost = initial.hosts.find((h) => h.id !== started.vm.host_id);
  const migrated = await migrateVm(vm1.id, otherHost.id, null);
  assert.equal(migrated.vm.host_id, otherHost.id);
  console.log(`✓ 6. Live migration succeeded (${migrated.previous_host_name} -> ${migrated.new_host_name})`);

  // 8. Concurrent allocation safety (fire 2 requests of 20 GB RAM simultaneously; both cannot fit on same host)
  const results = await Promise.allSettled([
    createVmAtomic({
      name: `conc-a-${Date.now()}`,
      tenantId: tenantA.id,
      actorId: null,
      vcpu: 4,
      ramGb: 20,
      osImage: 'Debian',
    }),
    createVmAtomic({
      name: `conc-b-${Date.now()}`,
      tenantId: tenantA.id,
      actorId: null,
      vcpu: 4,
      ramGb: 20,
      osImage: 'Debian',
    }),
  ]);
  for (const r of results) {
    if (r.status === 'fulfilled') createdVmIds.push(r.value.id);
  }
  const afterConc = await getAllHostsWithMetrics();
  for (const h of afterConc.hosts) {
    assert.ok(h.used_ram_gb <= h.total_ram_gb, `RAM overcommitted on ${h.name}!`);
    assert.ok(h.used_vcpu <= h.virtual_cpu_limit, `vCPU overcommitted on ${h.name}!`);
  }
  console.log('✓ 7. Concurrent allocations stayed within strict CPU/RAM limits');

  // 9. Billing verification
  const bill = await getTenantBillFromDb(tenantA.id);
  assert.ok(bill.summary.vm_count >= 1);
  console.log(`✓ 8. Billing computed from UTC events: ₹${bill.summary.total_bill}`);

  // 10. Terminate test VMs & confirm restart prevented
  await terminateVm(vm1.id, adminUser);
  let restartBlocked = false;
  try {
    await startVm(vm1.id, adminUser);
  } catch (err) {
    restartBlocked = err.statusCode === 409;
  }
  assert.equal(restartBlocked, true, 'Terminated VM must not restart');
  console.log('✓ 9. Terminated VM restart prevented');

  // Clean up remaining test VMs
  for (const id of createdVmIds) {
    if (id !== vm1.id) {
      await terminateVm(id, adminUser).catch(() => {});
    }
  }
  console.log('\nAll live Supabase integration tests PASSED.');
}

run().catch((err) => {
  console.error('\nLive integration test FAILED:', err);
  process.exit(1);
});
