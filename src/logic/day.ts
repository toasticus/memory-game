/** A day runs 4 AM to 4 AM local time; weeks start Monday 4 AM. */
const DAY_START_HOUR = 4;

function shifted(now: Date) {
  return new Date(now.getTime() - DAY_START_HOUR * 3600_000);
}

export function dayKey(now = new Date()): string {
  const d = shifted(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Day key of the Monday that starts the week containing `now`. */
export function weekKey(now = new Date()): string {
  const d = shifted(now);
  const back = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - back);
  return dayKey(new Date(d.getTime() + DAY_START_HOUR * 3600_000));
}

export function daysBetween(a: string, b: string): number {
  const pa = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  const pb = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
  return Math.round((pb - pa) / 86_400_000);
}

export function longDate(now = new Date()): string {
  return shifted(now).toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' }).toLowerCase();
}
