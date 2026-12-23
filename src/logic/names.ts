/** Name matching for typed (and later spoken) answers. */
import type { Identity } from '../model/types';

export function normalize(s: string): string {
  // đ, œ and æ don't split into a letter and an accent, so they're spelled out.
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z\s'-]/g, ' ').replace(/\s+/g, ' ').trim();
}
const squash = (s: string) => normalize(s).replace(/[\s'-]/g, '');

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** Rough sound-alike key: Kathryn and Katherine both become "ktrn". */
export function soundKey(s: string): string {
  const w = squash(s).replace(/ph/g, 'f').replace(/ck|c|q/g, 'k').replace(/sh/g, 's').replace(/z/g, 's').replace(/x/g, 'ks');
  const rest = w.slice(1).replace(/[aeiouyhw]/g, '');
  return (w[0] + rest).replace(/(.)\1+/g, '$1');
}

/** Misspellings allowed: 1 edit for short names, 2 for names of 7+ letters. */
const allowed = (name: string) => (name.length <= 3 ? 0 : name.length < 7 ? 1 : 2);

export interface NameMatch { correct: boolean; close: boolean; lastName: boolean }

/** The names a person answers to: their first name, their nickname, and other spellings, if any. */
export function acceptedNames(i: Pick<Identity, 'firstName' | 'nickname' | 'altSpellings'>): string[] {
  return [i.nickname, i.firstName, ...(i.altSpellings ?? [])].filter(Boolean) as string[];
}

export function displayName(i: Pick<Identity, 'firstName' | 'nickname'>): string {
  return i.nickname ?? i.firstName;
}

/**
 * `otherNames`: names of other people you know. A typo is forgiven, but typing
 * someone else's actual name (Dana for Diana) is not.
 */
export function matchName(input: string, i: Pick<Identity, 'firstName' | 'nickname' | 'altSpellings' | 'lastName'>, otherNames?: Set<string>): NameMatch {
  const words = normalize(input).split(' ').filter(Boolean);
  if (!words.length) return { correct: false, close: false, lastName: false };
  let best: { close: boolean; used: number } | null = null;
  for (const name of acceptedNames(i)) {
    const n = squash(name);
    const span = normalize(name).split(' ').length;
    // Try the first 1..span+1 words, so "Mark Anthony", "markanthony" and "Mark-Anthony" all work.
    for (let k = 1; k <= Math.min(words.length, span + 1); k++) {
      const typed = words.slice(0, k).join('');
      const d = levenshtein(typed, n);
      if (d === 0) { best = { close: false, used: k }; break; }
      // Sound-alikes only for longer names, so Dana never passes for Diana.
      const soundsAlike = n.length >= 6 && d <= 3 && soundKey(typed) === soundKey(n);
      const isSomeoneElse = otherNames?.has(typed) ?? false;
      if ((d <= allowed(n) || soundsAlike) && !isSomeoneElse && (!best || best.close)) best = { close: true, used: k };
    }
    if (best && !best.close) break;
  }
  if (!best) return { correct: false, close: false, lastName: false };
  const rest = words.slice(best.used).join('');
  const last = squash(i.lastName);
  const lastName = rest.length > 0 && levenshtein(rest, last) <= Math.min(1, allowed(last));
  return { correct: true, close: best.close, lastName };
}

/** Squashed names of everyone in a list, for matchName's otherNames. */
export function nameSet(ids: Pick<Identity, 'firstName' | 'nickname' | 'altSpellings'>[]): Set<string> {
  return new Set(ids.flatMap((i) => acceptedNames(i).map(squash)));
}
