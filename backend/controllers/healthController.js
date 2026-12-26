import SYSTEM_CONFIG from '../config/systemConfig.js';

export function getHealth(_req, res) {
  return res.status(200).json({
    roll_no: SYSTEM_CONFIG.HEALTH.rollNo,
    problem: SYSTEM_CONFIG.PROBLEM_NUMBER,
    commit: SYSTEM_CONFIG.HEALTH.commit,
  });
}
