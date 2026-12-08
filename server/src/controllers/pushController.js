import { getVapidConfiguration } from '../services/webPush.js';
import { PushSubscription } from '../models/index.js';

function sameUser(left, right) {
  return String(left) === String(right);
}

function publicKeyUnavailable(res) {
  return res.status(503).json({ message: 'Web Push is not configured' });
}

export function getPushPublicKey(req, res) {
  const configuration = getVapidConfiguration();
  if (!configuration) return publicKeyUnavailable(res);
  return res.status(200).json({ publicKey: configuration.publicKey });
}

export async function subscribePush(req, res) {
  if (!getVapidConfiguration()) return publicKeyUnavailable(res);
  const userId = req.user._id;
  const { endpoint, keys, userAgent = '' } = req.body;

  try {
    const existing = await PushSubscription.findOne({ endpoint });
    if (existing && !sameUser(existing.user, userId)) {
      return res.status(409).json({ message: 'This push subscription is already in use' });
    }

    if (existing) {
      existing.keys = keys;
      existing.userAgent = userAgent || req.get('User-Agent') || '';
      existing.lastSeenAt = new Date();
      await existing.save();
      return res.status(200).json({ subscribed: true });
    }

    await PushSubscription.create({
      user: userId,
      endpoint,
      keys,
      userAgent: userAgent || req.get('User-Agent') || '',
      lastSeenAt: new Date()
    });
    return res.status(201).json({ subscribed: true });
  } catch (error) {
    if (error?.code === 11000) {
      try {
        const owner = await PushSubscription.findOne({ endpoint }).select('user');
        if (owner && !sameUser(owner.user, userId)) {
          return res.status(409).json({ message: 'This push subscription is already in use' });
        }
        if (owner) {
          await PushSubscription.updateOne(
            { _id: owner._id, user: userId },
            { $set: { keys, userAgent, lastSeenAt: new Date() } }
          );
          return res.status(200).json({ subscribed: true });
        }
      } catch {
        console.error('Could not update a push subscription');
        return res.status(500).json({ message: 'Could not save push subscription' });
      }
    }
    console.error('Could not save a push subscription');
    return res.status(500).json({ message: 'Could not save push subscription' });
  }
}

export async function unsubscribePush(req, res) {
  try {
    await PushSubscription.deleteOne({
      user: req.user._id,
      endpoint: req.body.endpoint
    });
    return res.status(204).end();
  } catch (error) {
    console.error('Could not remove a push subscription');
    return res.status(500).json({ message: 'Could not remove push subscription' });
  }
}
