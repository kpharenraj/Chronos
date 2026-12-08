// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import api from '../src/api/axios.js';
import usePushNotifications from '../src/hooks/usePushNotifications.js';

vi.mock('../src/api/axios.js', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn()
  }
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  delete window.navigator.serviceWorker;
});

function makeStore() {
  return configureStore({
    reducer: {
      auth: (state = { data: { _id: 'push-user' } }) => state
    }
  });
}

function Harness() {
  const push = usePushNotifications();
  return (
    <>
      <span data-testid="push-status">{push.status}</span>
      <button onClick={() => push.setPushEnabled(true)}>Enable</button>
    </>
  );
}

function installPushMocks({ subscription = null } = {}) {
  const activeSubscription = { current: subscription };
  const newSubscription = {
    endpoint: 'https://push.example.test/new-sub',
    expirationTime: null,
    unsubscribe: vi.fn().mockResolvedValue(true),
    toJSON: () => ({
      endpoint: 'https://push.example.test/new-sub',
      keys: { p256dh: 'publicKey', auth: 'authKey' }
    })
  };
  const subscribe = vi.fn().mockImplementation(async () => {
    activeSubscription.current = newSubscription;
    return newSubscription;
  });
  const registration = {
    pushManager: {
      getSubscription: vi.fn(async () => activeSubscription.current),
      subscribe
    }
  };
  Object.defineProperty(window.navigator, 'serviceWorker', {
    configurable: true,
    value: {
      ready: Promise.resolve(registration),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }
  });
  vi.stubGlobal('PushManager', class PushManager {});
  return { activeSubscription, newSubscription, registration, subscribe };
}

function installNotificationPermission(permission = 'default') {
  class MockNotification {}
  MockNotification.permission = permission;
  MockNotification.requestPermission = vi.fn(async () => {
    MockNotification.permission = 'granted';
    return 'granted';
  });
  vi.stubGlobal('Notification', MockNotification);
  return MockNotification;
}

describe('background push subscription', () => {
  it('requests permission from the enable click and registers with the server', async () => {
    const notification = installNotificationPermission();
    const { subscribe } = installPushMocks();
    api.get.mockResolvedValue({ data: { publicKey: 'A'.repeat(64) } });
    api.post.mockResolvedValue({ data: { subscribed: true } });
    render(
      <Provider store={makeStore()}>
        <Harness />
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('push-status').textContent).toBe('unsubscribed');
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enable' }));
    });

    await waitFor(() => {
      expect(screen.getByTestId('push-status').textContent).toBe('subscribed');
    });
    expect(notification.requestPermission).toHaveBeenCalledOnce();
    expect(api.get).toHaveBeenCalledWith('/push/public-key');
    expect(subscribe).toHaveBeenCalledWith(expect.objectContaining({
      userVisibleOnly: true,
      applicationServerKey: expect.any(Uint8Array)
    }));
    expect(api.post).toHaveBeenCalledWith('/push/subscribe', expect.objectContaining({
      endpoint: 'https://push.example.test/new-sub',
      keys: { p256dh: 'publicKey', auth: 'authKey' },
      userAgent: expect.any(String)
    }));
  });

  it('re-subscribes when a saved subscription has expired', async () => {
    installNotificationPermission('granted');
    const expired = {
      endpoint: 'https://push.example.test/expired',
      expirationTime: Date.now() - 1,
      unsubscribe: vi.fn().mockResolvedValue(true)
    };
    const { subscribe } = installPushMocks({ subscription: expired });
    localStorage.setItem('chronos:push-enabled:push-user', 'true');
    api.get.mockResolvedValue({ data: { publicKey: 'A'.repeat(64) } });
    api.post.mockResolvedValue({ data: { subscribed: true } });
    render(
      <Provider store={makeStore()}>
        <Harness />
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('push-status').textContent).toBe('subscribed');
    });
    expect(expired.unsubscribe).toHaveBeenCalledOnce();
    expect(subscribe).toHaveBeenCalledOnce();
  });
});
