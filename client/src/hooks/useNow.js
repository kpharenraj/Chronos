import { useEffect, useState } from 'react';
import dayjs from 'dayjs';

export default function useNow() {
  const [now, setNow] = useState(() => dayjs());

  useEffect(() => {
    const intervalId = setInterval(() => setNow(dayjs()), 30_000);
    return () => clearInterval(intervalId);
  }, []);

  return now;
}
