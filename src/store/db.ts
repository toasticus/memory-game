/** Everything the app remembers lives on the phone, in IndexedDB. */
import { openDB, type IDBPDatabase } from 'idb';
import type { Person, RoundResult, Settings } from '../model/types';

let dbp: Promise<IDBPDatabase> | null = null;
function db() {
  dbp ??= openDB('memory-game', 1, {
    upgrade(d) {
      d.createObjectStore('people', { keyPath: 'id' });
      const rounds = d.createObjectStore('rounds', { keyPath: 'id', autoIncrement: true });
      rounds.createIndex('day', 'day');
      d.createObjectStore('kv');
    },
  });
  return dbp;
}

export const DEFAULT_SETTINGS: Settings = { meetRegions: ['usa', 'philippines'], scheme: 'ivory', pattern: 'lattice', newPerDay: 5 };

export async function loadAll() {
  const d = await db();
  const [people, rounds, settings] = await Promise.all([
    d.getAll('people') as Promise<Person[]>,
    d.getAll('rounds') as Promise<RoundResult[]>,
    d.get('kv', 'settings') as Promise<Settings | undefined>,
  ]);
  return { people, rounds, settings: { ...DEFAULT_SETTINGS, ...settings } };
}

export async function savePeople(people: Person[]) {
  const d = await db();
  const tx = d.transaction('people', 'readwrite');
  await Promise.all([...people.map((p) => tx.store.put(p)), tx.done]);
}

export async function saveRound(r: RoundResult): Promise<number> {
  return (await (await db()).add('rounds', r)) as number;
}

export async function saveSettings(s: Settings) {
  await (await db()).put('kv', s, 'settings');
}
