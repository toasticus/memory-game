/** Points and labels. Thresholds are starting guesses, to tune after real play. */
export const LABELS: [string, number][] = [
  ['Cosmic Genius', 170], ['Mental Juggernaut', 130], ['Brilliant', 100], ['Excellent', 80], ['Great', 60], ['Good', 40], ['Warmed up', 0],
];

export function labelFor(points: number): string {
  return LABELS.find(([, min]) => points >= min)![0];
}

/** Sprint: 7 base + up to 3 for speed (full under 2 s, none after 6 s), -2 for a close misspelling, +2 for the last name. */
export function sprintPoints(a: { correct: boolean; close: boolean; lastName: boolean; ms: number }): number {
  if (!a.correct) return 0;
  const speed = 3 * Math.min(1, Math.max(0, (6000 - a.ms) / 4000));
  return Math.round((7 + speed - (a.close ? 2 : 0) + (a.lastName ? 2 : 0)) * 10) / 10;
}

/** Facts to name: worth 100 with one clue, 20 less for each extra clue (the face is the last clue). */
export function factsWorth(cluesShown: number): number {
  return Math.max(20, 100 - 20 * (cluesShown - 1));
}

export function factsPoints(a: { correct: boolean; close: boolean; lastName: boolean; clues: number }): number {
  if (!a.correct) return 0;
  return factsWorth(a.clues) - (a.close ? 10 : 0) + (a.lastName ? 10 : 0);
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
