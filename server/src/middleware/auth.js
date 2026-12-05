import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';

export default async function authenticate(req, res, next) {
  const authorization = req.get('Authorization');
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    return res.status(401).json({ message: 'Authentication token is required' });
  }

  const { JWT_SECRET } = process.env;
  if (!JWT_SECRET) {
    return next(new Error('JWT_SECRET is not configured'));
  }

  let payload;
  try {
    payload = jwt.verify(match[1], JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Invalid or expired authentication token' });
  }

  if (typeof payload !== 'object' || typeof payload.sub !== 'string') {
    return res.status(401).json({ message: 'Invalid or expired authentication token' });
  }

  try {
    const user = await User.findById(payload.sub).select('-password');
    if (!user) {
      return res.status(401).json({ message: 'Invalid or expired authentication token' });
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}
