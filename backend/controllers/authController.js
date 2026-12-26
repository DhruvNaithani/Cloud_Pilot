import { sendSuccess } from '../utils/responseHandler.js';
import SYSTEM_CONFIG from '../config/systemConfig.js';

export async function getMe(req, res) {
  return sendSuccess(res, {
    user: req.user,
    system: {
      physical_hosts: SYSTEM_CONFIG.PHYSICAL_HOSTS,
      physical_cpu_per_host: SYSTEM_CONFIG.PHYSICAL_CPU_CORES_PER_HOST,
      virtual_cpu_limit_per_host: SYSTEM_CONFIG.VIRTUAL_CPU_CAPACITY_PER_HOST,
      cpu_overcommit_ratio: SYSTEM_CONFIG.CPU_OVERCOMMIT_RATIO,
      ram_gb_per_host: SYSTEM_CONFIG.PHYSICAL_RAM_GB_PER_HOST,
      ram_overcommit_allowed: SYSTEM_CONFIG.RAM_OVERCOMMIT_ALLOWED,
      billing_rates: SYSTEM_CONFIG.BILLING_RATES,
    },
  });
}
