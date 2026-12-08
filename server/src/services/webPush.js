import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const webPush = require('web-push');

export function getVapidConfiguration() {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (
    !VAPID_PUBLIC_KEY
    || !VAPID_PRIVATE_KEY
    || !/^mailto:[^\s@]+@[^\s@]+$/.test(VAPID_SUBJECT || '')
  ) return null;
  return {
    publicKey: VAPID_PUBLIC_KEY,
    privateKey: VAPID_PRIVATE_KEY,
    subject: VAPID_SUBJECT
  };
}

export function configureWebPush() {
  const configuration = getVapidConfiguration();
  if (!configuration) return false;
  try {
    webPush.setVapidDetails(
      configuration.subject,
      configuration.publicKey,
      configuration.privateKey
    );
    return true;
  } catch {
    throw new Error('VAPID configuration is invalid');
  }
}

export default webPush;
