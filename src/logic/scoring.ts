/** Points and labels. Thresholds are starting guesses, to tune after real play. */
export const LABELS: [string, number][] = [
  ['Cosmic Genius', 170], ['Mental Juggernaut', 130], ['Brilliant', 100], ['Excellent', 80], ['Great', 60], ['Good', 40], ['Warmed up', 0],
];

export function labelFor(points: number): string {
  return LABELS.find(([, min]) => points >= min)![0];
}

/** Party meter share for a day, by that day's label. */
export function partyShare(label: string): number {
  switch (label) {
    case 'Warmed up': return 1 / 6;
    case 'Good': return 1 / 5;
    case 'Great': return 1 / 4;
    case 'Excellent': return 1 / 3;
    default: return 1 / 2;
  }
}

export function meterWords(f: number): string {
  if (f <= 0) return 'empty';
  if (f >= 1) return 'full';
  const sixths = Math.max(1, Math.min(5, Math.round(f * 6)));
  return ['', 'one-sixth full', 'a third full', 'half full', 'two-thirds full', 'nearly full'][sixths];
}
