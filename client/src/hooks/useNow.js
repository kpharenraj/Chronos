import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  addDays,
  atTimeInUserTz,
  DEFAULT_TIMEZONE,
  nowInUserTz,
  todayStr
} from '../utils/time.js';

export default function useNow(timezoneOverride) {
  const savedTimezone = useSelector(
    (state) => state.auth?.data?.timezone || DEFAULT_TIMEZONE
  );
  const timezone = timezoneOverride || savedTimezone;
  const [now, setNow] = useState(() => nowInUserTz(timezone));

  useEffect(() => {
    let midnightTimeout;
    function refresh() {
      const current = nowInUserTz(timezone);
      setNow(current);
      clearTimeout(midnightTimeout);
      const tomorrow = addDays(todayStr(timezone, current), 1);
      const nextMidnight = atTimeInUserTz(tomorrow, '00:00:00', timezone);
      midnightTimeout = setTimeout(
        refresh,
        Math.max(1, nextMidnight.valueOf() - current.valueOf() + 10)
      );
    }

    refresh();
    const intervalId = setInterval(() => setNow(nowInUserTz(timezone)), 30_000);
    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') refresh();
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearTimeout(midnightTimeout);
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [timezone]);

  return now;
}
