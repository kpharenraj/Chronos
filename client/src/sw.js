import { clientsClaim } from 'workbox-core';
import {
  createHandlerBoundToURL,
  cleanupOutdatedCaches,
  precacheAndRoute
} from 'workbox-precaching';
import {
  NavigationRoute,
  registerRoute
} from 'workbox-routing';
import { NetworkOnly } from 'workbox-strategies';

self.skipWaiting();
clientsClaim();

const precacheManifest = self.__WB_MANIFEST.filter(({ url }) => (
  !new URL(url, self.location.href).pathname.startsWith('/api/')
));
precacheAndRoute(precacheManifest);
cleanupOutdatedCaches();

registerRoute(
  ({ url }) => url.pathname === '/api' || url.pathname.startsWith('/api/'),
  new NetworkOnly()
);
registerRoute(new NavigationRoute(
  createHandlerBoundToURL('/index.html'),
  { denylist: [/^\/api(?:\/|$)/] }
));

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let payload = {};
    try {
      payload = event.data?.json() || {};
    } catch (error) {
      console.error('Could not parse a Chronos push payload', error);
      payload = { body: event.data?.text() || 'A Chronos reminder is due.' };
    }

    const windows = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });
    const focusedChronosWindow = windows.some((client) => (
      client.visibilityState === 'visible' && client.focused
    ));
    if (focusedChronosWindow) return;

    await self.registration.showNotification(payload.title || 'Chronos', {
      body: payload.body || 'A Chronos reminder is due.',
      tag: payload.tag || 'chronos:push',
      icon: '/chronos-192.png',
      badge: '/chronos-192.png',
      data: { url: payload.url || '/' }
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const target = new URL('/', self.location.origin).href;
    const windows = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        if (client.url !== target && 'navigate' in client) {
          await client.navigate(target);
        }
        await client.focus();
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true
  }).then((windows) => {
    for (const client of windows) {
      client.postMessage({ type: 'CHRONOS_PUSH_SUBSCRIPTION_CHANGED' });
    }
  }));
});
