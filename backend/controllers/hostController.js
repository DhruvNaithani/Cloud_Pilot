import { z } from 'zod';
import { sendSuccess } from '../utils/responseHandler.js';
import {
  getAllHostsWithMetrics,
  getHostHeatmapSnapshots,
  setHostPowerState,
} from '../services/hostService.js';
import { executeHostConsolidation, planHostConsolidation } from '../services/consolidationService.js';
import { getSupabaseAdmin } from '../config/db.js';
import { AppError } from '../utils/errors.js';

const powerSchema = z.object({
  power_state: z.enum(['Active', 'Powered Off']),
});

export async function listHosts(_req, res, next) {
  try {
    const data = await getAllHostsWithMetrics();
    return sendSuccess(res, data, 'Hosts retrieved successfully.');
  } catch (err) {
    return next(err);
  }
}

export async function updateHostPower(req, res, next) {
  try {
    const parsed = powerSchema.parse(req.body);
    const updated = await setHostPowerState(req.params.id, parsed.power_state);
    return sendSuccess(res, updated, `Host power state updated to ${parsed.power_state}.`);
  } catch (err) {
    return next(err);
  }
}

export async function getHeatmap(req, res, next) {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 12;
    const data = await getHostHeatmapSnapshots(limit);
    return sendSuccess(res, data, 'Host utilization heatmap retrieved.');
  } catch (err) {
    return next(err);
  }
}

export async function previewConsolidation(_req, res, next) {
  try {
    const supabase = getSupabaseAdmin();
    const [{ data: hosts, error: hErr }, { data: vms, error: vErr }] = await Promise.all([
      supabase.from('hosts').select('*').order('name', { ascending: true }),
      supabase.from('vms').select('*'),
    ]);
    if (hErr) throw new AppError(hErr.message, 500, 'DB_ERROR');
    if (vErr) throw new AppError(vErr.message, 500, 'DB_ERROR');

    const plan = planHostConsolidation(hosts || [], vms || []);
    return sendSuccess(res, plan, 'Consolidation plan generated.');
  } catch (err) {
    return next(err);
  }
}

export async function runConsolidation(req, res, next) {
  try {
    const result = await executeHostConsolidation(req.user.id);
    return sendSuccess(res, result, 'Host consolidation completed.');
  } catch (err) {
    return next(err);
  }
}
