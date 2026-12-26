/**
 * CloudPilot Centralized System Configuration
 * Single source of truth for all mandatory simulation parameters.
 * Never duplicate these constants elsewhere in the application.
 */

const PHYSICAL_HOSTS = 4;
const PHYSICAL_CPU_CORES_PER_HOST = 16;
const CPU_OVERCOMMIT_RATIO = 1.5;
const VIRTUAL_CPU_CAPACITY_PER_HOST = Math.floor(
  PHYSICAL_CPU_CORES_PER_HOST * CPU_OVERCOMMIT_RATIO
); // 24 vCPU
const PHYSICAL_RAM_GB_PER_HOST = 32;
const RAM_OVERCOMMIT_ALLOWED = false;

const PLACEMENT_POLICIES = Object.freeze({
  BEST_FIT: 'best_fit',
  FIRST_FIT: 'first_fit',
});

const DEFAULT_PLACEMENT_POLICY = PLACEMENT_POLICIES.BEST_FIT;

const BILLING_RATES = Object.freeze({
  CURRENCY: 'INR',
  CURRENCY_SYMBOL: '₹',
  CPU_PER_VCPU_HOUR: 3.0,
  RAM_PER_GB_HOUR: 0.5,
});

const VM_STATUSES = Object.freeze({
  RUNNING: 'Running',
  STOPPED: 'Stopped',
  TERMINATED: 'Terminated',
});

const HOST_POWER_STATES = Object.freeze({
  ACTIVE: 'Active',
  POWERED_OFF: 'Powered Off',
});

const EVENT_TYPES = Object.freeze({
  VM_CREATED: 'VM_CREATED',
  VM_STARTED: 'VM_STARTED',
  VM_STOPPED: 'VM_STOPPED',
  VM_TERMINATED: 'VM_TERMINATED',
  VM_MIGRATED: 'VM_MIGRATED',
  VM_RESTART_FAILED: 'VM_RESTART_FAILED',
  RESOURCE_ALLOCATION_FAILED: 'RESOURCE_ALLOCATION_FAILED',
  HOST_CONSOLIDATED: 'HOST_CONSOLIDATED',
  AUTO_SCALED: 'AUTO_SCALED',
});

const ROLES = Object.freeze({
  ADMIN: 'admin',
  TENANT: 'tenant',
});

/**
 * Simulated energy model for Host Consolidation bonus feature.
 * Assumption: An active physical server consumes 250W baseline power;
 * powering off an idle host saves 250W (0.25 kW) continuously.
 */
const ENERGY_SIMULATION = Object.freeze({
  WATTS_PER_ACTIVE_HOST: 250,
  HOURS_PER_DAY: 24,
  CO2_KG_PER_KWH: 0.82, // Approximate India grid emission factor (simulated)
});

const SYSTEM_CONFIG = Object.freeze({
  PROBLEM_NUMBER: 1,
  PHYSICAL_HOSTS,
  PHYSICAL_CPU_CORES_PER_HOST,
  CPU_OVERCOMMIT_RATIO,
  VIRTUAL_CPU_CAPACITY_PER_HOST,
  PHYSICAL_RAM_GB_PER_HOST,
  RAM_OVERCOMMIT_ALLOWED,
  PLACEMENT_POLICIES,
  DEFAULT_PLACEMENT_POLICY,
  BILLING_RATES,
  VM_STATUSES,
  HOST_POWER_STATES,
  EVENT_TYPES,
  ROLES,
  ENERGY_SIMULATION,
  HEALTH: Object.freeze({
    get rollNo() {
      return process.env.ROLL_NO || 'CONFIGURE_ROLL_NO_IN_ENV';
    },
    get commit() {
      return process.env.GIT_COMMIT || 'CONFIGURE_GIT_COMMIT_IN_ENV';
    },
  }),
});

export default SYSTEM_CONFIG;
