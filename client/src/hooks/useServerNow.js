import { useEffect, useState } from 'react';
import { serverNow, subscribeServerClock } from '../utils/serverClock.js';

export default function useServerNow(refreshMs = 250) {
  const [now, setNow] = useState(() => serverNow());

  useEffect(() => {
    const refresh = () => setNow(serverNow());
    const unsubscribe = subscribeServerClock(refresh);
    const intervalId = window.setInterval(refresh, refreshMs);
    refresh();
    return () => {
      unsubscribe();
      window.clearInterval(intervalId);
    };
  }, [refreshMs]);

  return now;
}
