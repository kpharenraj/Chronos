import { todayIn } from '../utils/dates.js';

export function getTime(req, res) {
  const now = new Date();
  return res.status(200).json({
    now: now.toISOString(),
    today: todayIn(req.user.timezone, now),
    timezone: req.user.timezone
  });
}
