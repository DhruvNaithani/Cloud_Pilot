import { z } from 'zod';
import SYSTEM_CONFIG from '../config/systemConfig.js';
import { sendSuccess, sendError } from '../utils/responseHandler.js';
import { isAdmin } from '../middleware/roleMiddleware.js';
import {
  createVmAtomic,
  getVmByIdForUser,
  listOsImages,
  listVmsForUser,
} from '../services/vmService.js';
import { startVm, stopVm, terminateVm } from '../services/lifecycleService.js';
import { migrateVm } from '../services/migrationService.js';
import { recommendVmConfig } from '../services/aiAssistantService.js';
import { AppError } from '../utils/errors.js';

export const createVmSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'VM name must be at least 2 characters.')
    .max(64, 'VM name must be 64 characters or fewer.'),
  tenant_id: z.string().uuid('tenant_id must be a valid UUID.').optional(),
  vcpu: z.preprocess(
    (val) => (val === '' || val === null || typeof val === 'boolean' ? NaN : Number(val)),
    z
      .number({ invalid_type_error: 'vCPU must be a valid number.' })
      .finite('vCPU must be a finite integer.')
      .int('vCPU must be a whole integer.')
      .min(1, 'vCPU must be at least 1.')
      .max(
        SYSTEM_CONFIG.VIRTUAL_CPU_CAPACITY_PER_HOST,
        `Requested vCPU exceeds maximum host capacity (${SYSTEM_CONFIG.VIRTUAL_CPU_CAPACITY_PER_HOST} vCPU).`
      )
  ),
  ram_gb: z.preprocess(
    (val) => (val === '' || val === null || typeof val === 'boolean' ? NaN : Number(val)),
    z
      .number({ invalid_type_error: 'RAM must be a valid number.' })
      .finite('RAM must be a finite number.')
      .positive('RAM must be greater than 0 GB.')
      .max(
        SYSTEM_CONFIG.PHYSICAL_RAM_GB_PER_HOST,
        `Requested RAM exceeds maximum host capacity (${SYSTEM_CONFIG.PHYSICAL_RAM_GB_PER_HOST} GB RAM).`
      )
  ),
  os_image: z.string().trim().min(2, 'OS image is required.'),
});

const patchVmSchema = z.object({
  action: z.enum(['start', 'stop', 'terminate', 'migrate']).optional(),
  status: z.enum(['Running', 'Stopped', 'Terminated']).optional(),
  target_host_id: z.string().uuid('target_host_id must be a valid UUID.').optional(),
});

const migrateSchema = z.object({
  target_host_id: z.string().uuid('target_host_id must be a valid UUID.'),
});

const recommendSchema = z.object({
  prompt: z.string().trim().min(4, 'Describe your workload in at least 4 characters.').max(500),
});

export async function getOsImages(_req, res, next) {
  try {
    const images = await listOsImages();
    return sendSuccess(res, images, 'OS image catalogue retrieved.');
  } catch (err) {
    return next(err);
  }
}

export async function listVms(req, res, next) {
  try {
    const vms = await listVmsForUser(req.user, {
      status: req.query.status,
      host_id: req.query.host_id,
      tenant_id: req.query.tenant_id,
      search: req.query.search,
    });
    return sendSuccess(res, vms, 'Virtual machines retrieved.');
  } catch (err) {
    return next(err);
  }
}

export async function getVm(req, res, next) {
  try {
    const vm = await getVmByIdForUser(req.params.id, req.user);
    return sendSuccess(res, vm, 'Virtual machine retrieved.');
  } catch (err) {
    return next(err);
  }
}

export async function createVm(req, res, next) {
  try {
    const parsed = createVmSchema.parse(req.body);

    // NEVER trust tenant_id sent by a non-admin tenant user
    let tenantId;
    if (isAdmin(req.user)) {
      tenantId = parsed.tenant_id || req.user.tenant_id;
      if (!tenantId) {
        return sendError(
          res,
          'Administrators must specify tenant_id when creating a VM.',
          400,
          'TENANT_REQUIRED'
        );
      }
    } else {
      tenantId = req.user.tenant_id;
      if (!tenantId) {
        return sendError(res, 'Your profile is not linked to a tenant.', 403, 'TENANT_MISSING');
      }
    }

    const created = await createVmAtomic({
      name: parsed.name,
      tenantId,
      actorId: req.user.id,
      vcpu: parsed.vcpu,
      ramGb: parsed.ram_gb,
      osImage: parsed.os_image,
    });

    return sendSuccess(
      res,
      created,
      `VM "${created.name}" provisioned on ${created.host_name}.`,
      201
    );
  } catch (err) {
    return next(err);
  }
}

export async function patchVm(req, res, next) {
  try {
    const parsed = patchVmSchema.parse(req.body);
    const vmId = req.params.id;

    // Resolve action from explicit `action`, `status`, or `target_host_id`
    let action = parsed.action;
    if (!action && parsed.target_host_id) {
      action = 'migrate';
    } else if (!action && parsed.status) {
      if (parsed.status === 'Running') action = 'start';
      if (parsed.status === 'Stopped') action = 'stop';
      if (parsed.status === 'Terminated') action = 'terminate';
    }

    if (!action) {
      throw new AppError(
        'Provide an action: "start", "stop", "terminate", or "migrate" (with target_host_id).',
        400,
        'INVALID_ACTION'
      );
    }

    if (action === 'stop') {
      const result = await stopVm(vmId, req.user);
      return sendSuccess(res, result, 'VM stopped and resources released.');
    }

    if (action === 'start') {
      const result = await startVm(vmId, req.user);
      const msg = result.auto_migrated
        ? `Original host was full. VM automatically migrated to ${result.new_host_name} and started.`
        : `VM started on ${result.new_host_name}.`;
      return sendSuccess(res, result, msg);
    }

    if (action === 'terminate') {
      const result = await terminateVm(vmId, req.user);
      return sendSuccess(res, result, 'VM terminated. Historical records preserved.');
    }

    if (action === 'migrate') {
      if (!isAdmin(req.user)) {
        return sendError(res, 'Only administrators can migrate virtual machines.', 403, 'FORBIDDEN');
      }
      if (!parsed.target_host_id) {
        return sendError(res, 'target_host_id is required for migration.', 400, 'INVALID_INPUT');
      }
      const result = await migrateVm(vmId, parsed.target_host_id, req.user.id);
      return sendSuccess(
        res,
        result,
        `VM migrated from ${result.previous_host_name} to ${result.new_host_name}.`
      );
    }

    throw new AppError(`Unsupported action: ${action}`, 400, 'INVALID_ACTION');
  } catch (err) {
    return next(err);
  }
}

export async function migrateVmExplicit(req, res, next) {
  try {
    const parsed = migrateSchema.parse(req.body);
    const result = await migrateVm(req.params.id, parsed.target_host_id, req.user.id);
    return sendSuccess(
      res,
      result,
      `VM migrated from ${result.previous_host_name} to ${result.new_host_name}.`
    );
  } catch (err) {
    return next(err);
  }
}

export async function deleteVm(req, res, next) {
  try {
    const result = await terminateVm(req.params.id, req.user);
    return sendSuccess(res, result, 'VM terminated. Historical records preserved.');
  } catch (err) {
    return next(err);
  }
}

export async function getVmRecommendation(req, res, next) {
  try {
    const parsed = recommendSchema.parse(req.body);
    const rec = recommendVmConfig(parsed.prompt);
    return sendSuccess(res, rec, 'VM configuration recommendation generated.');
  } catch (err) {
    return next(err);
  }
}
