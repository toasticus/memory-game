import { expect, it } from 'vitest';
import type { Person } from '../model/types';
import { resumePeople, retireDue } from './schedule';

const met = (id: string, metDay: string, status: Person['status'] = 'active'): Person =>
  ({ id, identityId: id, faceId: id, metDay, metAt: 0, flaggedImageIds: [], status, appearances: 0 });

it('does not count days with the face games switched off toward retiring', () => {
  const people = [met('a', '2026-12-20'), met('b', '2026-11-01', 'retired')];
  expect(resumePeople(people, '2026-12-24', '2027-03-04').map((p) => p.id)).toEqual(['a']);
  expect(retireDue(people, '2027-03-20')).toEqual([]);
  expect(retireDue(people, '2027-03-21').map((p) => p.id)).toEqual(['a']);
});
