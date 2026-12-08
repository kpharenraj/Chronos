import { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import api from '../api/axios.js';
import { primeAudio } from '../utils/beep.js';

function getPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return window.Notification.permission;
}

function getPreference(key) {
  if (!key) return null;
  try {
    const saved = localStorage.getItem(key);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
  } catch (error) {
    console.error('Could not read the Chronos push preference', error);
  }
  return null;
}

function setPreference(key, value) {
  if (!key) return;
  try {
    localStorage.setItem(key, String(value));
  } catch (error) {
    console.error('Could not save the Chronos push preference', error);
  }
}

function readEndpoint(key) {
  if (!key) return '';
  try {
    return localStorage.getItem(key) || '';
  } catch (error) {
    console.error('Could not read the Chronos push endpoint', error);
    return '';
  }
}

function saveEndpoint(key, endpoint) {
  if (!key) return;
  try {
    if (endpoint) localStorage.setItem(key, endpoint);
    else localStorage.removeItem(key);
  } catch (error) {
    console.error('Could not update the Chronos push endpoint', error);
  }
}

function getErrorMessage(error) {
  return error.response?.data?.message || error.message || 'Web Push could not be configured.';
}

function decodeApplicationServerKey(value) {
  const padding = '='.repeat((4 - (value.length % 4)) % 4);
  const base64 = `${value}${padding}`.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(window.atob(base64), (character) => character.charCodeAt(0));
}

export default function usePushNotifications() {
  const userId = useSelector((state) => state.auth.data?._id);
  const preferenceKey = userId ? `chronos:push-enabled:${userId}` : null;
  const endpointKey = userId ? `chronos:push-endpoint:${userId}` : null;
  const [initialIntent] = useState(() => getPreference(preferenceKey));
  const [permission, setPermission] = useState(getPermission);
  const [status, setStatus] = useState('checking');
  const [error, setError] = useState('');
  const enabledRef = useRef(initialIntent === true);
  const requestPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      return 'unsupported';
    }
    primeAudio();
    try {
      const result = await window.Notification.requestPermission();
      setPermission(result);
      return result;
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      return 'denied';
    }
  }, []);

  const submitSubscription = useCallback(async (subscription) => {
    const body = subscription.toJSON();
    body.userAgent = navigator.userAgent.slice(0, 500);
    await api.post('/push/subscribe', body);
    saveEndpoint(endpointKey, subscription.endpoint);
  }, [endpointKey]);

  const createBrowserSubscription = useCallback(async (registration) => {
    const response = await api.get('/push/public-key');
    const publicKey = response.data?.publicKey;
    if (typeof publicKey !== 'string' || !publicKey) {
      throw new Error('The Web Push public key is unavailable.');
    }
    return registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeApplicationServerKey(publicKey)
    });
  }, []);

  const synchronizeSubscription = useCallback(async (intent) => {
    if (
      typeof window === 'undefined'
      || !('serviceWorker' in navigator)
      || !('PushManager' in window)
      || !('Notification' in window)
    ) {
      setStatus('unavailable');
      return;
    }
    try {
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (subscription?.expirationTime && subscription.expirationTime <= Date.now()) {
        await subscription.unsubscribe();
        subscription = null;
      }
      if (subscription && intent === true) {
        await submitSubscription(subscription);
        setPreference(preferenceKey, true);
        enabledRef.current = true;
        setStatus('subscribed');
        setError('');
        return;
      }
      if (subscription) {
        if (intent === false) {
          const endpoint = subscription.endpoint;
          await subscription.unsubscribe();
          saveEndpoint(endpointKey, '');
          await api.delete('/push/unsubscribe', {
            data: { endpoint }
          });
        } else {
          await subscription.unsubscribe();
          saveEndpoint(endpointKey, '');
        }
      }
      if (intent === true && !subscription) {
        if (window.Notification.permission !== 'granted') {
          setStatus('unsubscribed');
          setError(
            window.Notification.permission === 'denied'
              ? 'Allow notifications in your browser site settings before enabling background notifications.'
              : 'Grant browser notification permission to restore background notifications.'
          );
          return;
        }
        subscription = await createBrowserSubscription(registration);
        await submitSubscription(subscription);
        setPreference(preferenceKey, true);
        enabledRef.current = true;
        setStatus('subscribed');
        setError('');
        return;
      }
      enabledRef.current = false;
      setStatus('unsubscribed');
    } catch (syncError) {
      enabledRef.current = false;
      setStatus('unsubscribed');
      setError(getErrorMessage(syncError));
    }
  }, [createBrowserSubscription, preferenceKey, submitSubscription]);

  useEffect(() => {
    const intent = getPreference(preferenceKey);
    enabledRef.current = intent === true;
    setStatus('checking');
    setError('');
    void synchronizeSubscription(intent);
  }, [preferenceKey, synchronizeSubscription]);

  useEffect(() => {
    function handleWorkerMessage(event) {
      if (event.data?.type === 'CHRONOS_PUSH_SUBSCRIPTION_CHANGED' && enabledRef.current) {
        void synchronizeSubscription(true);
      }
    }
    function handleVisibility() {
      if (document.visibilityState === 'visible' && enabledRef.current) {
        void synchronizeSubscription(true);
      }
    }
    navigator.serviceWorker?.addEventListener?.('message', handleWorkerMessage);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);
    return () => {
      navigator.serviceWorker?.removeEventListener?.('message', handleWorkerMessage);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
    };
  }, [synchronizeSubscription]);

  useEffect(() => {
    const refreshPermission = () => setPermission(getPermission());
    window.addEventListener('focus', refreshPermission);
    document.addEventListener('visibilitychange', refreshPermission);
    return () => {
      window.removeEventListener('focus', refreshPermission);
      document.removeEventListener('visibilitychange', refreshPermission);
    };
  }, []);

  const setPushEnabled = useCallback(async (enabled) => {
    setError('');
    setStatus('checking');
    if (!enabled) {
      try {
        let endpoint = readEndpoint(endpointKey);
        if ('serviceWorker' in navigator) {
          const registration = await navigator.serviceWorker.ready;
          const subscription = await registration.pushManager?.getSubscription();
          endpoint = subscription?.endpoint || endpoint;
          if (endpoint) {
            await api.delete('/push/unsubscribe', { data: { endpoint } });
          }
          if (subscription) await subscription.unsubscribe();
        } else if (endpoint) {
          await api.delete('/push/unsubscribe', { data: { endpoint } });
        }
        setPreference(preferenceKey, false);
        saveEndpoint(endpointKey, '');
        enabledRef.current = false;
        setStatus('unsubscribed');
      } catch (disableError) {
        try {
          const registration = await navigator.serviceWorker?.ready;
          const subscription = await registration?.pushManager?.getSubscription();
          if (subscription) await subscription.unsubscribe();
        } catch (unsubscribeError) {
          console.error('Could not remove the browser push subscription');
        }
        setPreference(preferenceKey, false);
        saveEndpoint(endpointKey, '');
        enabledRef.current = false;
        setStatus('unsubscribed');
        setError(getErrorMessage(disableError));
      }
      return;
    }

    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        throw new Error('Background notifications are not supported by this browser.');
      }
      const granted = permission === 'default'
        ? await requestPermission()
        : permission;
      if (granted !== 'granted') {
        throw new Error(
          granted === 'denied'
            ? 'Allow notifications in your browser site settings before enabling background notifications.'
            : 'Browser notifications are unavailable.'
        );
      }
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (subscription?.expirationTime && subscription.expirationTime <= Date.now()) {
        await subscription.unsubscribe();
        subscription = null;
      }
      if (!subscription) {
        subscription = await createBrowserSubscription(registration);
      }
      setPreference(preferenceKey, true);
      enabledRef.current = true;
      await submitSubscription(subscription);
      setStatus('subscribed');
    } catch (enableError) {
      setStatus('unsubscribed');
      setError(getErrorMessage(enableError));
    }
  }, [
    createBrowserSubscription,
    endpointKey,
    permission,
    preferenceKey,
    requestPermission,
    submitSubscription
  ]);

  return {
    permission,
    status,
    error,
    active: status === 'subscribed' || (status === 'checking' && enabledRef.current),
    requestPermission,
    setPushEnabled
  };
}
