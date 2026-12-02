import { useEffect, useRef, useState } from 'react';

/**
 * Countdown driven solely by the server-supplied expiry timestamp, so image
 * updates never restart it. Ticks twice a second for a smooth mm:ss display.
 */
export function useCountdown(expiresAtMs: number | null): {
  remainingMs: number;
  expired: boolean;
} {
  const [now, setNow] = useState(() => Date.now());
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setNow(Date.now());
    if (expiresAtMs === null) {
      return undefined;
    }
    intervalRef.current = setInterval(() => {
      setNow(Date.now());
    }, 500);
    return () => {
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [expiresAtMs]);

  const remaining = expiresAtMs === null ? 0 : Math.max(0, expiresAtMs - now);
  return { remainingMs: remaining, expired: expiresAtMs !== null && remaining === 0 };
}

export function formatCountdown(remainingMsValue: number): string {
  const totalSeconds = Math.ceil(remainingMsValue / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
