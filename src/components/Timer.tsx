import { useEffect, useState } from 'preact/hooks';
import { Stopwatch } from './icons';

/** Whole-activity time in whole seconds. Fixed width so the icon never shifts. */
export function Timer({ startedAt, stopped }: { startedAt: number; stopped?: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (stopped) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [stopped]);
  const s = Math.max(0, Math.floor(((stopped ?? now) - startedAt) / 1000));
  return (
    <span role="timer" aria-label="Activity time" class="timer">
      <Stopwatch />
      <span>{formatTime(s)}</span>
    </span>
  );
}

export function formatTime(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
