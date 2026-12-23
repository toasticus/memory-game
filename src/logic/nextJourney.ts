import { NO_ENERGY, WITH_ENERGY, makeJourney, type Journey } from './journey';

/**
 * Boards without energy can take a second or more to make on a phone, so the next one is made ahead of time in the background.
 */
let next: Promise<Journey> | null = null;

function makeInBackground(): Promise<Journey> {
  return new Promise<Journey>((resolve, reject) => {
    const worker = new Worker(new URL('./journey.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Journey>) => { resolve(e.data); worker.terminate(); };
    worker.onerror = (e) => { reject(new Error(e.message)); worker.terminate(); };
  }).catch(() => makeJourney(NO_ENERGY)); // no worker available: make it here instead
}

/** Starts on the next board without energy, unless one is waiting already. */
export function prepareJourney() {
  next ??= makeInBackground();
}

/** A new board. */
export async function takeJourney(energy: boolean): Promise<Journey> {
  if (energy) return makeJourney(WITH_ENERGY);
  prepareJourney();
  const journey = next!;
  next = null;
  return journey;
}
