/** Rule checker for the identity bank: every relationship must fit ages and genders (design doc table). */
import type { ContentBank, Identity } from '../../src/model/types';
import { acceptedNames, normalize } from '../../src/logic/names';

export function checkBank(bank: ContentBank) {
  const errors: string[] = [];
  const summary: string[] = [];
  const byId = new Map(bank.identities.map((i) => [i.id, i]));
  const label = (i: Identity) => `${i.id} ${i.nickname ?? i.firstName} ${i.lastName} (${i.age}${i.gender[0]})`;

  for (const region of bank.regions) {
    const ids = bank.identities.filter((i) => i.region === region);
    // Unique display names and first names within a region, so answers are never ambiguous.
    const names = new Map<string, string>();
    for (const i of ids) for (const n of new Set(acceptedNames(i).map(normalize))) {
      const k = n.replace(/[ '-]/g, '');
      if (names.has(k)) errors.push(`${region}: duplicate first name ${n} (${names.get(k)}, ${i.id})`);
      names.set(k, i.id);
    }
    const teens = ids.filter((i) => i.age <= 19).length, older = ids.filter((i) => i.age >= 61).length;
    const ages = ids.map((i) => i.age).sort((a, b) => a - b);
    let couples = 0, sameSex = 0, wideGap = 0;
    for (const i of ids) for (const f of i.facts) if (f.relation && (f.relation.type === 'spouse' || f.relation.type === 'partner')) {
      const o = byId.get(f.relation.otherId)!;
      if (i.id < o.id) { couples++; if (o.gender === i.gender) sameSex++; if (Math.abs(o.age - i.age) >= 10) wideGap++; }
    }
    const circles = new Set(ids.map((i) => i.circleId));
    summary.push(`${region}: ${ids.length} people, median age ${ages[Math.floor(ages.length / 2)]}, ` +
      `aged 19 or under 1 in ${(ids.length / Math.max(1, teens)).toFixed(1)}, aged 61+ 1 in ${(ids.length / Math.max(1, older)).toFixed(1)}, ` +
      `${ids.filter((i) => i.gender === 'female').length} women/girls, ${circles.size} circles, ` +
      `${couples} couples named in facts (${sameSex} same-sex, ${wideGap} with a 10+ year gap)`);
  }

  for (const i of bank.identities) {
    if (i.facts.length !== 6) errors.push(`${label(i)}: has ${i.facts.length} facts`);
    const rels = i.facts.filter((f) => f.relation);
    if (rels.length !== 2) errors.push(`${label(i)}: has ${rels.length} relation facts`);
    if (rels.length === 2 && rels[0].relation!.otherId === rels[1].relation!.otherId) errors.push(`${label(i)}: both relations name the same person`);
    if (!bank.faces.some((f) => f.id === i.faceId)) errors.push(`${label(i)}: missing face`);
    const face = bank.faces.find((f) => f.id === i.faceId);
    if (face && (face.gender !== i.gender || face.age !== i.age)) errors.push(`${label(i)}: face does not match`);
    for (const f of i.facts) {
      if (!f.text.trim() || /\{host\}|undefined/.test(f.text)) errors.push(`${label(i)}: bad fact text "${f.text}"`);
      if (!f.keywords.length) errors.push(`${label(i)}: fact "${f.text}" has no keywords`);
      if (!f.relation) continue;
      const o = byId.get(f.relation.otherId);
      if (!o) { errors.push(`${label(i)}: relation to missing ${f.relation.otherId}`); continue; }
      if (o.id === i.id) errors.push(`${label(i)}: relation to self`);
      if (o.region !== i.region) errors.push(`${label(i)}: relation crosses regions`);
      const gap = Math.abs(i.age - o.age);
      const bad = (why: string) => errors.push(`${label(i)} → ${label(o)} [${f.relation!.type}] ${why}: "${f.text}"`);
      const female = (x: Identity) => x.gender === 'female';
      switch (f.relation.type) {
        case 'spouse': case 'partner':
          if (i.age < 18 || o.age < 18) bad('under 18');
          if (gap > 20) bad('age gap over 20');
          break;
        case 'parent':
          if (o.age + 18 > i.age || i.age - o.age > 45) bad('parent age gap');
          if (/mother|mom/.test(f.text) !== female(i)) bad('parent noun vs gender');
          break;
        case 'child':
          if (i.age + 18 > o.age || o.age - i.age > 45) bad('child age gap');
          if (/daughter/.test(f.text) !== female(i)) bad('child noun vs gender');
          break;
        case 'grandparent': case 'grandchild':
          if (gap < 36) bad('grandparent gap');
          break;
        case 'sibling':
          if (gap > 12) bad('sibling gap over 12');
          if (/sister/.test(f.text) !== female(i)) bad('sibling noun vs gender');
          if (/older/.test(f.text) && i.age <= o.age) bad('older sibling is not older');
          if (/younger/.test(f.text) && i.age >= o.age) bad('younger sibling is not younger');
          break;
        case 'coworker':
          if (i.age < 16 || o.age < 16) bad('coworker under 16');
          break;
        case 'college-friend':
          if (i.age < 20 || o.age < 20 || gap > 5) bad('college friend ages');
          if (/roommate/.test(f.text) && i.gender !== o.gender) bad('roommate genders');
          break;
        case 'classmate':
          if (gap > 2) bad('classmate gap');
          break;
        case 'teacher':
          if (i.age < 21) bad('teacher is not an adult');
          break;
        case 'student':
          if (o.age < 21) bad('teacher is not an adult');
          break;
        case 'parent-in-law': case 'child-in-law':
          if (gap < 15) bad('in-law gap');
          break;
        case 'friend':
          if (/kumare/.test(f.text) && !female(i)) bad('kumare must be a woman');
          if (/kumpare/.test(f.text) && female(i)) bad('kumpare must be a man');
          break;
      }
      if (i.age < 18 && ['spouse', 'partner', 'coworker', 'college-friend'].includes(f.relation.type)) bad('under-18 relation not allowed');
    }
  }
  return { errors, summary };
}
