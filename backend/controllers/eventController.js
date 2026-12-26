import { sendSuccess } from '../utils/responseHandler.js';
import { listEventsForUser } from '../services/eventService.js';

export async function listEvents(req, res, next) {
  try {
    const events = await listEventsForUser(req.user, {
      vm_id: req.query.vm_id,
      tenant_id: req.query.tenant_id,
      event_type: req.query.event_type,
      limit: req.query.limit,
    });
    return sendSuccess(res, events, 'Activity events retrieved.');
  } catch (err) {
    return next(err);
  }
}
