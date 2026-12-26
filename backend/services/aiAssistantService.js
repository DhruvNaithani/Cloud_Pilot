import SYSTEM_CONFIG from '../config/systemConfig.js';
import { roundTo } from '../utils/resourceCalculator.js';

/**
 * Rule-based plain-English VM sizing assistant (zero external API keys required).
 * Produces a recommended VM configuration validated against CloudPilot limits,
 * along with estimated hourly cost.
 */
export function recommendVmConfig(promptText = '') {
  const text = String(promptText || '').toLowerCase();

  let os_image = 'Ubuntu Server';
  if (text.includes('windows') || text.includes('.net') || text.includes('iis') || text.includes('active directory')) {
    os_image = 'Windows Server';
  } else if (text.includes('centos') || text.includes('rhel') || text.includes('redhat') || text.includes('enterprise linux')) {
    os_image = 'CentOS';
  } else if (text.includes('debian') || text.includes('minimal') || text.includes('lightweight')) {
    os_image = 'Debian';
  }

  let vcpu = 2;
  let ram_gb = 4;
  let workload = 'General purpose / Web service';

  // Detect student/user count
  const userMatch = text.match(/(\d+)\s*(students?|users?|concurrent|people|connections?)/);
  const userCount = userMatch ? Number(userMatch[1]) : 0;

  if (text.includes('ml') || text.includes('machine learning') || text.includes('ai') || text.includes('tensorflow') || text.includes('pytorch')) {
    vcpu = 8;
    ram_gb = 16;
    workload = 'Machine Learning / Compute-intensive';
  } else if (text.includes('database') || text.includes('postgres') || text.includes('mysql') || text.includes('mongodb') || text.includes('redis')) {
    vcpu = 4;
    ram_gb = 12;
    workload = 'Database / Memory-intensive';
  } else if (text.includes('kubernetes') || text.includes('docker') || text.includes('ci/cd') || text.includes('jenkins')) {
    vcpu = 4;
    ram_gb = 8;
    workload = 'Container / Build Workload';
  } else if (text.includes('python') || text.includes('jupyter') || text.includes('lab') || text.includes('class')) {
    workload = 'Academic Lab / Notebook Environment';
    if (userCount >= 50) {
      vcpu = 8;
      ram_gb = 16;
    } else if (userCount >= 25) {
      vcpu = 4;
      ram_gb = 8;
    } else {
      vcpu = 2;
      ram_gb = 4;
    }
  } else if (text.includes('small') || text.includes('micro') || text.includes('test') || text.includes('blog') || text.includes('static')) {
    vcpu = 1;
    ram_gb = 2;
    workload = 'Lightweight / Dev & Test';
  } else if (text.includes('large') || text.includes('heavy') || text.includes('production') || text.includes('high traffic')) {
    vcpu = 8;
    ram_gb = 16;
    workload = 'High-Traffic Production';
  } else if (userCount >= 100) {
    vcpu = 8;
    ram_gb = 16;
    workload = 'Multi-user Application';
  } else if (userCount >= 40) {
    vcpu = 4;
    ram_gb = 8;
    workload = 'Multi-user Application';
  }

  // Enforce OS minimums
  if (os_image === 'Windows Server') {
    vcpu = Math.max(vcpu, 2);
    ram_gb = Math.max(ram_gb, 4);
  }
  if (os_image === 'CentOS') {
    ram_gb = Math.max(ram_gb, 2);
  }

  // Verify advisor output stays within single-host limits without silently reducing user-supplied requests
  if (vcpu < 1 || vcpu > SYSTEM_CONFIG.VIRTUAL_CPU_CAPACITY_PER_HOST) {
    throw new Error(`Advisor generated invalid vCPU (${vcpu}) outside host limits.`);
  }
  if (ram_gb < 1 || ram_gb > SYSTEM_CONFIG.PHYSICAL_RAM_GB_PER_HOST) {
    throw new Error(`Advisor generated invalid RAM (${ram_gb} GB) outside host limits.`);
  }

  const estimated_hourly_cost = roundTo(
    vcpu * SYSTEM_CONFIG.BILLING_RATES.CPU_PER_VCPU_HOUR +
      ram_gb * SYSTEM_CONFIG.BILLING_RATES.RAM_PER_GB_HOUR,
    2
  );

  const slug = workload
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 18);

  return {
    suggested_name: `${slug}-${vcpu}c-${ram_gb}g`,
    vcpu,
    ram_gb,
    os_image,
    workload_profile: workload,
    estimated_hourly_cost_inr: estimated_hourly_cost,
    rationale: `Based on "${promptText.trim()}", recommended ${vcpu} vCPU and ${ram_gb} GB RAM running ${os_image} (simulated) for ${workload.toLowerCase()}.`,
    engine: 'CloudPilot Deterministic Sizing Advisor (local, zero-cost)',
  };
}
