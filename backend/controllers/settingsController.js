import { z } from 'zod';
import { sendSuccess } from '../utils/responseHandler.js';
import { getPlacementPolicy, updatePlacementPolicy } from '../services/placementService.js';
import {
  evaluateAutoscaling,
  getAutoscalingConfig,
  updateAutoscalingConfig,
} from '../services/autoscalingService.js';

const placementSchema = z.object({
  policy: z.enum(['best_fit', 'first_fit']),
});

const autoscalingSchema = z.object({
  enabled: z.boolean().optional(),
  cpu_threshold_percent: z.coerce.number().min(10).max(99).optional(),
  cooldown_seconds: z.coerce.number().int().min(0).max(86400).optional(),
  max_vms: z.coerce.number().int().min(1).max(48).optional(),
  template: z
    .object({
      name_prefix: z.string().trim().min(2).max(32).optional(),
      vcpu: z.coerce.number().int().min(1).max(24).optional(),
      ram_gb: z.coerce.number().positive().max(32).optional(),
      os_image: z.string().trim().min(2).optional(),
    })
    .optional(),
});

const evaluateSchema = z.object({
  tenant_id: z.string().uuid().optional(),
  simulated_cpu_pct: z.coerce.number().min(0).max(100).optional(),
});

export async function getPlacement(_req, res, next) {
  try {
    const data = await getPlacementPolicy();
    return sendSuccess(res, data, 'Placement policy retrieved.');
  } catch (err) {
    return next(err);
  }
}

export async function patchPlacement(req, res, next) {
  try {
    const parsed = placementSchema.parse(req.body);
    const data = await updatePlacementPolicy(parsed.policy, req.user.id);
    return sendSuccess(res, data, `Placement policy switched to ${parsed.policy}.`);
  } catch (err) {
    return next(err);
  }
}

export async function getAutoscaling(_req, res, next) {
  try {
    const data = await getAutoscalingConfig();
    return sendSuccess(res, data, 'Auto-scaling configuration retrieved.');
  } catch (err) {
    return next(err);
  }
}

export async function patchAutoscaling(req, res, next) {
  try {
    const parsed = autoscalingSchema.parse(req.body);
    const data = await updateAutoscalingConfig(parsed, req.user.id);
    return sendSuccess(res, data, 'Auto-scaling configuration updated.');
  } catch (err) {
    return next(err);
  }
}

export async function runAutoscalingCheck(req, res, next) {
  try {
    const parsed = evaluateSchema.parse(req.body || {});
    const result = await evaluateAutoscaling({
      actorId: req.user.id,
      tenantId: parsed.tenant_id,
      simulatedCpuPct: parsed.simulated_cpu_pct,
    });
    return sendSuccess(res, result, result.reason);
  } catch (err) {
    return next(err);
  }
}
