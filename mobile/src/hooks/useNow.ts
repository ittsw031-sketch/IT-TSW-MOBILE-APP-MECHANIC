import { useEffect, useState } from "react";

/**
 * Waktu perangkat yang diperbarui berkala.
 * Dipakai untuk jam real-time dan timer Start/Finish.
 */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);

  return now;
}
