/**
 * Builds the identity bank and face specs for each region.
 *
 *   npx tsx tools/identities/generate.ts [--count 200]
 *
 * Writes public/content/bank.json (what the app loads) and
 * tools/faces/specs.json (prompts for the face generator on Zack's PC).
 * Output is deterministic for a given seed, so it can be regenerated safely.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ContentBank, Face, Fact, Gender, Identity, RegionId, RelationType } from '../../src/model/types';
import { usa } from './content/usa';
import { philippines } from './content/philippines';
import { vietnam } from './content/vietnam';
import { france } from './content/france';
import { egypt } from './content/egypt';
import { normalize } from '../../src/logic/names';
import { cohortFor, type Cohort, type Flavor, type Job, type RegionContent } from './types';
import { checkBank } from './check';
import { REDO } from './redo';

/** Every region, in the order the app lists them. */
export const REGIONS: RegionContent[] = [usa, philippines, vietnam, france, egypt];

// ---------- random helpers ----------
export function makeRng(seedText: string) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = {
    next,
    chance: (p: number) => next() < p,
    int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)],
    weighted: <T>(xs: readonly [T, number][]): T => {
      const total = xs.reduce((s, x) => s + x[1], 0);
      let u = next() * total;
      for (const [v, w] of xs) { if ((u -= w) < 0) return v; }
      return xs[xs.length - 1][0];
    },
    shuffle: <T>(xs: T[]): T[] => {
      for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; }
      return xs;
    },
    normal: () => {
      const u = 1 - next(), v = next();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
  };
  return r;
}
type Rng = ReturnType<typeof makeRng>;

/** Approved age curve: split normal, peak 30, sigma 11.2 below and 21.2 above, ages 12-80. */
export function sampleAge(rng: Rng): number {
  for (;;) {
    const below = rng.next() < 11.2 / (11.2 + 21.2);
    const z = Math.abs(rng.normal());
    const x = below ? 30 - z * 11.2 : 30 + z * 21.2;
    const age = Math.round(x);
    if (age >= 12 && age <= 80) return age;
  }
}

// ---------- working model ----------
interface P {
  idx: number;
  gender: Gender;
  age: number;
  eth: string;
  first?: string;
  nickname?: string;
  firstCommon?: boolean;
  last?: string;
  spouse?: number;
  married?: boolean;
  parents: number[];
  children: number[];
  workplace?: { id: string; label: string };
  job?: string;
  jobKeywords?: string[];
  school?: string;
  isTeacher?: boolean;
  student?: 'school' | 'college';
  college?: string;
  wentToCollege: boolean;
  retired?: boolean;
}

interface Edge { type: RelationType; other: number; text: string; keywords: string[]; family: boolean }

const STOP = new Set(['a', 'an', 'the', 'at', 'in', 'on', 'of', 'to', 'for', 'and', 'with', 'who', 'from', 'every', 'their', 'they', 'is', 'has', 'can', 'all']);
export function autoKeywords(text: string): string[] {
  return [...new Set(text.toLowerCase().replace(/\{[a-z]+\}/g, ' ').replace(/[^a-z0-9ñé'\- ]/g, ' ').split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP.has(w)))];
}

function fits(f: { minAge?: number; maxAge?: number; gender?: Gender }, p: { age: number; gender: Gender }) {
  return (f.minAge ?? 0) <= p.age && p.age <= (f.maxAge ?? 200) && (!f.gender || f.gender === p.gender);
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function generateRegion(c: RegionContent, count: number, seed = 'v1') {
  const rng = makeRng(`${c.region}:${seed}`);
  // Stratified ages: take evenly spaced quantiles of the approved curve, so even a
  // small bank matches its shape, then shuffle.
  const sample = Array.from({ length: 20000 }, () => sampleAge(rng)).sort((x, y) => x - y);
  const ages = rng.shuffle(Array.from({ length: count }, (_, i) => sample[Math.floor(((i + 0.5) / count) * sample.length)]));
  const people: P[] = [];
  for (let i = 0; i < count; i++) {
    people.push({
      idx: i, gender: i % 2 === 0 ? 'female' : 'male', age: ages[i],
      eth: rng.weighted(c.ethnicities.map((e) => [e.id, e.weight] as [string, number])),
      parents: [], children: [], wentToCollege: rng.chance(c.collegeRate),
    });
  }
  const adults = () => people.filter((p) => p.age >= 18);

  // ---- couples ----
  for (const a of rng.shuffle(adults().slice())) {
    if (a.spouse !== undefined) continue;
    const p = a.age >= 25 ? 0.62 : a.age >= 21 ? 0.25 : 0.05;
    if (!rng.chance(p)) continue;
    const sameSex = rng.chance(c.sameSexCoupleRate);
    const wantGender: Gender = sameSex ? a.gender : a.gender === 'female' ? 'male' : 'female';
    const wide = rng.chance(1 / 20);
    // Men are on average ~2 years older than their wives.
    const target = a.age + (sameSex ? 0 : a.gender === 'female' ? 2 : -2) + (wide ? (rng.chance(0.5) ? 1 : -1) * rng.int(11, 16) : rng.int(-4, 4));
    const sameEth = !rng.chance(c.interethnicRate);
    const cands = people.filter((b) => b !== a && b.spouse === undefined && b.gender === wantGender && b.age >= 18
      && Math.abs(b.age - a.age) <= (wide ? 20 : 9) && (!sameEth || b.eth === a.eth));
    if (!cands.length) continue;
    cands.sort((x, y) => Math.abs(x.age - target) - Math.abs(y.age - target));
    const b = cands[0];
    a.spouse = b.idx; b.spouse = a.idx;
    a.married = b.married = !rng.chance(c.unmarriedPartnerRate) && (a.gender !== b.gender || c.sameSexMarriage !== false);
  }

  // ---- parents and children ----
  const familyOf = (p: P) => (p.spouse !== undefined ? [p, people[p.spouse]] : [p]);
  for (const child of rng.shuffle(people.filter((p) => p.age <= 40))) {
    if (!rng.chance(child.age < 18 ? 0.8 : 0.45)) continue;
    const ideal = rng.int(24, 34);
    const options = people.filter((par) => {
      if (par === child || par.children.length >= 4) return false;
      const fam = familyOf(par);
      if (fam.some((q) => q === child || child.parents.includes(q.idx) || q.parents.includes(child.idx))) return false;
      if (child.spouse !== undefined && fam.some((q) => q.idx === child.spouse)) return false;
      const gaps = fam.map((q) => q.age - child.age);
      if (gaps.some((g) => g < 18 || g > 45)) return false;
      if (fam.length === 1 && !rng.chance(0.15)) return false;   // most kids here have two parents
      // Ethnicity: child matches a parent (or is mixed when the parents differ).
      if (!fam.some((q) => q.eth === child.eth) && !(fam.length === 2 && fam[0].eth !== fam[1].eth && child.eth === 'mixed')) return false;
      // Siblings within 12 years.
      return par.children.every((s) => Math.abs(people[s].age - child.age) <= 12);
    });
    if (!options.length) continue;
    options.sort((x, y) => Math.abs(x.age - child.age - ideal) - Math.abs(y.age - child.age - ideal));
    for (const par of familyOf(options[0])) { child.parents.push(par.idx); par.children.push(child.idx); }
  }

  // ---- last names ----
  const ethOf = (id: string) => c.ethnicities.find((e) => e.id === id)!;
  const surnameUse = new Map<string, number>();
  const freshSurname = (eth: string) => {
    const names = ethOf(eth).lastNames;
    if (Array.isArray(names[0])) return rng.weighted(names as [string, number][]);
    const list = names as string[];
    const min = Math.min(...list.map((n) => surnameUse.get(n) ?? 0));
    const name = rng.pick(list.filter((n) => (surnameUse.get(n) ?? 0) === min));
    surnameUse.set(name, (surnameUse.get(name) ?? 0) + 1);
    return name;
  };
  const birthName = new Map<number, string>();
  const birthSurname = (p: P): string => {
    if (birthName.has(p.idx)) return birthName.get(p.idx)!;
    let name: string;
    if (p.parents.length) {
      const pars = p.parents.map((i) => people[i]);
      const father = pars.find((q) => q.gender === 'male') ?? pars[0];
      name = currentSurname(father);
    } else {
      name = freshSurname(p.eth);
    }
    birthName.set(p.idx, name);
    return name;
  };
  const takesSpouseName = new Map<number, boolean>();
  const currentSurname = (p: P): string => {
    if (p.spouse !== undefined && p.married && p.gender === 'female' && people[p.spouse].gender === 'male') {
      if (!takesSpouseName.has(p.idx)) takesSpouseName.set(p.idx, rng.chance(c.wifeTakesNameRate));
      if (takesSpouseName.get(p.idx)) return birthSurname(people[p.spouse]);
    }
    return birthSurname(p);
  };
  for (const p of people) p.last = currentSurname(p);

  // ---- first names (unique within the region) ----
  // Compared without accents and in every accepted spelling, since that's how answers are checked.
  const used = new Set<string>();
  const keys = (n: string) => [n, ...(c.altSpellings?.[n] ?? [])].map((x) => normalize(x).replace(/[ '-]/g, ''));
  const isFree = (n: string) => !keys(n).some((k) => used.has(k));
  const use = (n: string) => { for (const k of keys(n)) used.add(k); };
  const cohortOrder: Record<Cohort, Cohort[]> = {
    older: ['older', 'middle', 'young', 'youth'], middle: ['middle', 'older', 'young', 'youth'],
    young: ['young', 'middle', 'youth', 'older'], youth: ['youth', 'young', 'middle', 'older'],
  };
  for (const p of people) {
    const e = ethOf(p.eth);
    let first: string | undefined, common = true;
    if (e.ethnicNames && rng.chance(e.ethnicNameShare)) {
      const free = e.ethnicNames[p.gender].filter(isFree);
      if (free.length) first = rng.pick(free);
    }
    if (!first) {
      for (const co of cohortOrder[cohortFor(p.age)]) {
        const lists = c.firstNames[co][p.gender];
        common = rng.chance(0.75);
        const primary = (common ? lists.common : lists.uncommon).filter(isFree);
        const secondary = (common ? lists.uncommon : lists.common).filter(isFree);
        if (primary.length) { first = rng.pick(primary); break; }
        if (secondary.length) { first = rng.pick(secondary); common = !common; break; }
      }
    }
    if (!first) throw new Error(`${c.region}: ran out of ${p.gender} first names`);
    use(first);
    p.first = first; p.firstCommon = common;
    const co = cohortFor(p.age);
    if (c.nicknames && co !== 'youth') {
      const rate = c.nicknames.rate * (co === 'older' ? 1.3 : co === 'middle' ? 1 : 0.5);
      const free = c.nicknames[p.gender].filter(isFree);
      if (free.length && rng.chance(rate)) { p.nickname = rng.pick(free); use(p.nickname); }
    }
  }

  // ---- school, work, retirement ----
  const majors = ['nursing', 'engineering', 'biology', 'business', 'film', 'computer science', 'architecture', 'education', 'accounting', 'music'];
  const schools = c.highSchools;
  for (const p of people) {
    if (p.age < 18) {
      p.student = 'school';
      const until = c.middleSchoolUntil;
      const pool = schools.filter((s) => until === undefined || s.includes('Middle') === (p.age <= until));
      // Siblings go to the same school when they can.
      const sib = p.parents.length ? people[p.parents[0]].children.map((i) => people[i]).find((s) => s.school && s.age < 18) : undefined;
      p.school = sib && pool.includes(sib.school!) ? sib.school : rng.pick(pool);
      const teen = c.teenJobs.filter((j) => fits(j, p));
      if (teen.length && rng.chance(0.25)) { const j = rng.pick(teen); p.job = j.text; p.jobKeywords = j.keywords; }
      else {
        const g = c.gradeName(p.age);
        p.job = `${/^[aeiou8]/i.test(g) || /^1[18]/.test(g) ? 'An' : 'A'} ${lower(g)} at ${p.school}`.replace('An grade', 'A grade');
        p.jobKeywords = [...autoKeywords(g), ...autoKeywords(p.school!), 'student'];
      }
    } else if (p.age <= 22 && rng.chance(0.6)) {
      p.student = 'college'; p.wentToCollege = true; p.college = rng.pick(c.colleges);
      const m = rng.pick(majors);
      p.job = `${/^[aeiou]/.test(m) ? 'An' : 'A'} ${m} student at ${p.college}`;
      p.jobKeywords = [...m.split(' '), 'student', ...autoKeywords(p.college)];
    } else if (p.age >= c.retireAge + rng.int(0, 6) && rng.chance(0.8)) {
      p.retired = true;
      const r = rng.pick(c.retiredFrom);
      p.job = `A retired ${r}`;
      p.jobKeywords = ['retired', ...autoKeywords(r)];
    }
  }
  // Workplaces: groups of 3-5 working adults.
  const workers = rng.shuffle(people.filter((p) => !p.job && p.age >= 18));
  const wpUse = new Map<string, number>();
  let wi = 0;
  while (wi < workers.length * 0.6) {
    const wp = rng.pick(c.workplaces);
    const size = rng.int(3, 5);
    const n = (wpUse.get(wp.id) ?? 0) + 1; wpUse.set(wp.id, n);
    const isSchool = wp.id === 'school';
    const label = isSchool ? rng.pick(schools.filter((s) => !s.includes('Middle')).concat(schools)) : wp.label;
    let placed = 0;
    for (let k = wi; k < workers.length && placed < size; k++) {
      const p = workers[k];
      if (p.job) continue;
      const jobs = wp.jobs.filter((j) => fits(j, p));
      if (!jobs.length) continue;
      const j = rng.pick(jobs);
      p.job = j.text; p.jobKeywords = j.keywords; p.workplace = { id: `${wp.id}-${n}`, label };
      if (isSchool) { p.school = label; p.isTeacher = /teacher/i.test(j.text); }
      placed++;
    }
    wi += size;
  }
  const soloUsed = new Set<string>();
  for (const p of people) {
    if (p.job) continue;
    let jobs: Job[] = c.soloJobs.filter((j) => fits(j, p) && !soloUsed.has(j.text));
    if (!jobs.length) jobs = c.soloJobs.filter((j) => fits(j, p));
    const j = rng.pick(jobs);
    soloUsed.add(j.text);
    p.job = j.text; p.jobKeywords = j.keywords;
  }

  // ---- relationship edges ----
  const edges = new Map<number, Edge[]>();
  const add = (a: P, e: Edge) => { const l = edges.get(a.idx) ?? []; if (!l.some((x) => x.other === e.other)) l.push(e); edges.set(a.idx, l); };
  const g = (p: P, f: string, m: string) => (p.gender === 'female' ? f : m);
  const kin = c.familyWords ?? { mother: 'mother', father: 'father', grandmother: 'grandmother', grandfather: 'grandfather' };
  const college = c.collegeWord ?? 'college';
  for (const a of people) {
    if (a.spouse !== undefined) {
      const b = people[a.spouse];
      add(a, a.married
        ? { type: 'spouse', other: b.idx, text: 'Married to {name}', keywords: ['married', 'spouse', g(b, 'wife', 'husband')], family: true }
        : { type: 'partner', other: b.idx, text: "{name}'s partner", keywords: ['partner', g(b, 'girlfriend', 'boyfriend')], family: true });
    }
    for (const ci of a.children) {
      const ch = people[ci];
      add(a, { type: 'parent', other: ci, text: `{name}'s ${g(a, kin.mother, kin.father)}`, keywords: g(a, 'mother mom mum', 'father dad').split(' '), family: true });
      add(ch, { type: 'child', other: a.idx, text: `{name}'s ${g(ch, 'daughter', 'son')}`, keywords: [g(ch, 'daughter', 'son'), 'child'], family: true });
      for (const gi of ch.children) {
        const gc = people[gi];
        add(a, { type: 'grandparent', other: gi, text: `{name}'s ${g(a, kin.grandmother, kin.grandfather)}`, keywords: [g(a, 'grandmother', 'grandfather'), g(a, 'lola', 'lolo'), 'grandparent'], family: true });
        add(gc, { type: 'grandchild', other: a.idx, text: `{name}'s ${g(gc, 'granddaughter', 'grandson')}`, keywords: [g(gc, 'granddaughter', 'grandson'), 'grandchild'], family: true });
      }
      if (ch.spouse !== undefined && ch.married && a.age - people[ch.spouse].age >= 15) {
        const inl = people[ch.spouse];
        add(a, { type: 'parent-in-law', other: inl.idx, text: `{name}'s ${g(a, 'mother', 'father')}-in-law`, keywords: ['in-law', g(a, 'mother', 'father')], family: true });
        add(inl, { type: 'child-in-law', other: a.idx, text: `{name}'s ${g(inl, 'daughter', 'son')}-in-law`, keywords: ['in-law', g(inl, 'daughter', 'son')], family: true });
      }
    }
    if (a.parents.length) {
      for (const si of people[a.parents[0]].children) {
        if (si === a.idx) continue;
        const s = people[si];
        const rel = a.age === s.age ? 'twin' : a.age > s.age ? 'older' : 'younger';
        const noun = g(a, 'sister', 'brother');
        add(a, { type: 'sibling', other: si, text: rel === 'twin' ? `{name}'s twin ${noun}` : `{name}'s ${rel} ${noun}`, keywords: [noun, 'sibling', rel], family: true });
      }
    }
  }
  // Coworkers
  const byWorkplace = new Map<string, P[]>();
  for (const p of people) if (p.workplace) byWorkplace.set(p.workplace.id, [...(byWorkplace.get(p.workplace.id) ?? []), p]);
  for (const group of byWorkplace.values()) {
    for (const a of group) for (const b of group) if (a !== b) {
      add(a, { type: 'coworker', other: b.idx, text: `{name}'s coworker at ${a.workplace!.label}`, keywords: ['coworker', 'works', 'colleague'], family: false });
    }
  }
  // Teachers and students; classmates
  for (const t of people.filter((p) => p.isTeacher)) {
    const pupils = rng.shuffle(people.filter((s) => s.student === 'school' && s.school === t.school)).slice(0, 2);
    for (const s of pupils) {
      add(t, { type: 'teacher', other: s.idx, text: "{name}'s teacher", keywords: ['teacher'], family: false });
      add(s, { type: 'student', other: t.idx, text: "One of {name}'s students", keywords: ['student'], family: false });
    }
  }
  for (const a of people.filter((p) => p.student === 'school')) {
    for (const b of people) if (b !== a && b.student === 'school' && b.school === a.school && Math.abs(a.age - b.age) <= 2 && !a.parents.some((x) => b.parents.includes(x))) {
      add(a, { type: 'classmate', other: b.idx, text: "{name}'s classmate", keywords: ['classmate', 'class', 'school'], family: false });
    }
  }
  // College friends
  for (const a of people.filter((p) => p.wentToCollege && p.age >= 20)) {
    const mates = people.filter((b) => b !== a && b.wentToCollege && b.age >= 20 && Math.abs(a.age - b.age) <= 5 && b.idx !== a.spouse);
    if (!mates.length || !rng.chance(0.5)) continue;
    const b = rng.pick(mates);
    const roommate = a.gender === b.gender && rng.chance(0.4);
    const t = roommate ? `{name}'s ${college} roommate` : `{name}'s friend from ${college}`;
    add(a, { type: 'college-friend', other: b.idx, text: t, keywords: ['college', roommate ? 'roommate' : 'friend'], family: false });
    add(b, { type: 'college-friend', other: a.idx, text: t, keywords: ['college', roommate ? 'roommate' : 'friend'], family: false });
  }

  // Choose two relation facts per person. Mutual edges are preferred so circles stay tight.
  const chosen = new Map<number, Edge[]>();
  const order = rng.shuffle(people.slice()).sort((x, y) => (edges.get(x.idx)?.length ?? 0) - (edges.get(y.idx)?.length ?? 0));
  const inbound = new Map<number, number>();
  const friendEdge = (a: P, b: P): Edge => {
    const ctx = c.friendContexts.filter((f) => fits(f, a) && fits(f, b));
    const neighborText = rng.chance(0.5) ? "{name}'s next-door neighbor" : 'Lives across the street from {name}';
    if (ctx.length && a.age >= 16 && b.age >= 16 && Math.abs(a.age - b.age) <= 15 && rng.chance(0.6)) {
      const f = rng.pick(ctx);
      return { type: 'friend', other: b.idx, text: f.text, keywords: f.keywords ?? autoKeywords(f.text), family: false };
    }
    return { type: 'neighbor', other: b.idx, text: neighborText, keywords: ['neighbor', 'street'], family: false };
  };
  for (const a of order) {
    const list = rng.shuffle((edges.get(a.idx) ?? []).slice());
    const fam = list.filter((e) => e.family);
    const other = list.filter((e) => !e.family);
    const picks: Edge[] = [];
    // Variety: one family tie and one outside tie when possible.
    if (fam.length) picks.push(fam.sort((x, y) => (inbound.get(x.other) ?? 0) - (inbound.get(y.other) ?? 0))[0]);
    for (const e of other.sort((x, y) => (inbound.get(x.other) ?? 0) - (inbound.get(y.other) ?? 0))) { if (picks.length >= 2) break; if (!picks.some((p) => p.other === e.other)) picks.push(e); }
    for (const e of fam) { if (picks.length >= 2) break; if (!picks.some((p) => p.other === e.other)) picks.push(e); }
    while (picks.length < 2) {
      // Friend or neighbor from someone this person's circle already touches, else anyone.
      const near = picks.flatMap((e) => (chosen.get(e.other) ?? []).map((x) => x.other));
      const pool = (near.length ? near : people.map((q) => q.idx)).map((i) => people[i])
        .filter((b) => b !== a && !picks.some((p) => p.other === b.idx) && b.idx !== a.spouse && !a.parents.includes(b.idx) && !a.children.includes(b.idx));
      const b = pool.length ? rng.pick(pool) : rng.pick(people.filter((q) => q !== a && !picks.some((p) => p.other === q.idx)));
      const e = friendEdge(a, b);
      picks.push(e);
    }
    for (const e of picks) inbound.set(e.other, (inbound.get(e.other) ?? 0) + 1);
    chosen.set(a.idx, picks);
  }

  // ---- circles: chunk the graph of chosen ties into groups of 4-8 ----
  const adj = new Map<number, Set<number>>();
  for (const [a, es] of chosen) for (const e of es) {
    (adj.get(a) ?? adj.set(a, new Set()).get(a)!).add(e.other);
    (adj.get(e.other) ?? adj.set(e.other, new Set()).get(e.other)!).add(a);
  }
  const circleOf = new Map<number, number>();
  let circleN = 0;
  const leftovers: number[] = [];
  for (const start of people.map((p) => p.idx)) {
    if (circleOf.has(start)) continue;
    const group: number[] = [];
    const queue = [start];
    const seen = new Set([start]);
    while (queue.length && group.length < 7) {
      const x = queue.shift()!;
      if (circleOf.has(x)) continue;
      group.push(x);
      for (const y of [...(adj.get(x) ?? [])].sort((m, n) => m - n)) if (!seen.has(y) && !circleOf.has(y)) { seen.add(y); queue.push(y); }
    }
    if (group.length >= 4) { circleN++; for (const x of group) circleOf.set(x, circleN); }
    else { for (const x of group) circleOf.set(x, -1); leftovers.push(...group); }
  }
  // Small leftovers join the circle of someone they are tied to, else form mixed circles.
  for (const x of leftovers) {
    const tied = [...(adj.get(x) ?? [])].map((y) => circleOf.get(y)!).find((cid) => cid > 0);
    circleOf.set(x, tied ?? -1);
  }
  const loose = people.filter((p) => circleOf.get(p.idx) === -1).map((p) => p.idx);
  for (let i = 0; i < loose.length; i += 6) { circleN++; for (const x of loose.slice(i, i + 6)) circleOf.set(x, circleN); }

  // ---- facts ----
  const pad = (n: number) => String(n + 1).padStart(4, '0');
  const idOf = (p: P) => `${c.region}-${pad(p.idx)}`;
  const faceIdOf = (p: P) => `${c.region}-f${pad(p.idx)}`;
  const hobbyUse = new Map<string, number>();
  const pickFlavor = (list: Flavor[], p: P, avoid: string[] = []) => {
    const ok = list.filter((f) => fits(f, p) && !avoid.includes(f.text));
    const min = Math.min(...ok.map((f) => hobbyUse.get(f.text) ?? 0));
    const f = rng.pick(ok.filter((x) => (hobbyUse.get(x.text) ?? 0) <= min + 1));
    hobbyUse.set(f.text, (hobbyUse.get(f.text) ?? 0) + 1);
    return f;
  };
  const metUse = new Map<string, number>();
  const identities: Identity[] = people.map((p) => {
    const metOk = c.metPlaces.filter((m) => fits(m, p));
    const minUse = Math.min(...metOk.map((m) => metUse.get(m.text) ?? 0));
    const met = rng.pick(metOk.filter((m) => (metUse.get(m.text) ?? 0) <= minUse));
    metUse.set(met.text, (metUse.get(met.text) ?? 0) + 1);
    const host = rng.pick(c.hostNames.filter((h) => h !== p.first && h !== p.nickname));
    const metText = met.text.replace('{host}', host);
    const hobby = pickFlavor(c.hobbies, p);
    const second = rng.chance(0.6) ? pickFlavor(c.quirks, p) : pickFlavor(c.hobbies, p, [hobby.text]);
    const [r1, r2] = chosen.get(p.idx)!;
    const relFact = (e: Edge, n: number): Fact => ({
      id: `rel${n}`, category: 'relation', text: e.text, prompt: 'Who do they know?',
      keywords: [...e.keywords, (people[e.other].nickname ?? people[e.other].first!).toLowerCase()],
      relation: { type: e.type, otherId: idOf(people[e.other]) },
    });
    const facts: Fact[] = [
      { id: 'job', category: 'job', text: p.job!, prompt: p.age < 18 ? 'School or job?' : 'What do they do?', keywords: p.jobKeywords ?? autoKeywords(p.job!) },
      { id: 'met', category: 'met', text: metText, prompt: 'Where did you meet?', keywords: met.keywords ?? autoKeywords(metText) },
      relFact(r1, 1),
      { id: 'hobby1', category: 'hobby', text: hobby.text, prompt: 'Hobby or quirk?', keywords: hobby.keywords ?? autoKeywords(hobby.text) },
      relFact(r2, 2),
      { id: 'hobby2', category: 'hobby', text: second.text, prompt: 'Hobby or quirk?', keywords: second.keywords ?? autoKeywords(second.text) },
    ];
    return {
      id: idOf(p), region: c.region, gender: p.gender, age: p.age, firstName: p.first!, nickname: p.nickname, altSpellings: c.altSpellings?.[p.first!], lastName: p.last!,
      firstNameCommon: p.firstCommon!, facts, circleId: `${c.region}-c${String(circleOf.get(p.idx)).padStart(3, '0')}`, faceId: faceIdOf(p),
    };
  });

  const faces = people.map((p) => buildFace(c, rng, p, faceIdOf(p)));
  return { identities, faces: faces.map((f) => f.face), specs: faces.map((f) => f.spec) };
}

// ---------- faces ----------
export interface FaceSpec { faceId: string; region: RegionId; seed: number; prompt: string; width: number; height: number }

const FEATURES = [
  ['a round face with full cheeks', 'a long narrow face', 'a square face with a strong jaw', 'a heart-shaped face with a pointed chin', 'a broad face with wide cheekbones', 'an oval face with a high forehead', 'a lean angular face with hollow cheeks', 'a small face with a receding chin'],
  ['a wide flat nose', 'a long straight nose', 'a small upturned nose', 'a prominent curved nose', 'a short rounded nose', 'a slightly crooked nose', 'a narrow pointed nose'],
  ['wide-set eyes', 'close-set eyes', 'deep-set eyes', 'large round eyes', 'small narrow eyes', 'heavy-lidded eyes', 'downturned eyes'],
  ['thick straight eyebrows', 'thin arched eyebrows', 'bushy eyebrows', 'sparse light eyebrows', 'short angled eyebrows'],
  ['full lips', 'thin lips', 'a wide mouth', 'a small mouth', 'slightly protruding ears', 'a cleft chin', 'visible smile lines', 'uneven skin with a few old acne marks'],
];
/** One of each kind of feature. Drawn from its own random stream, so everything else about a person stays the same. */
function features(faceId: string): string {
  const rng = makeRng(`features:${faceId}`);
  return FEATURES.map((xs) => rng.pick(xs)).join(', ');
}

function buildFace(c: RegionContent, rng: Rng, p: P, faceId: string): { face: Face; spec: FaceSpec } {
  const e = c.ethnicities.find((x) => x.id === p.eth)!;
  const female = p.gender === 'female';
  const noun = p.age < 18 ? (female ? 'teenage girl' : 'teenage boy') : p.age < 25 ? (female ? 'young woman' : 'young man') : (female ? 'woman' : 'man');
  const grayP = p.age < 35 ? 0.02 : p.age < 45 ? 0.15 : p.age < 55 ? 0.45 : p.age < 65 ? 0.75 : 0.92;
  let hairColor = rng.weighted(e.hairColors);
  if (rng.chance(grayP)) hairColor = p.age >= 65 ? rng.pick(['gray', 'white', 'silver']) : rng.pick(['salt-and-pepper', 'graying ' + hairColor]);
  const texture = /black american|black french|multiracial/i.test(e.faceDesc) ? rng.pick(['coily', 'curly', 'tightly curled', 'braided']) : rng.weighted(c.hairTextures ?? [['straight', 55], ['wavy', 30], ['curly', 15]] as [string, number][]);
  let hairLength: string;
  if (female) hairLength = rng.weighted([['long', 30], ['shoulder-length', 30], ['short bob-length', 15], ['pixie-cut', 7], ['tied-back', 18]] as [string, number][]);
  else if (p.age > 40 && rng.chance(0.3)) hairLength = rng.chance(0.25) ? 'bald' : 'thinning, receding';
  else hairLength = rng.weighted([['short', 55], ['close-cropped', 20], ['medium-length', 18], ['buzz-cut', 7]] as [string, number][]);
  const scarf = female && p.age >= 18 && e.headscarfRate && rng.chance(e.headscarfRate) ? rng.pick(c.headscarfColors!) : undefined;
  if (scarf) { hairColor = 'covered'; hairLength = 'headscarf'; }
  const hair = scarf ? `wearing a ${scarf} hijab headscarf that fully covers her hair, ears and neck` : hairLength === 'bald' ? 'a bald head' : `${hairLength} ${texture} ${hairColor} hair`;
  let facialHair: string | undefined;
  if (!female && p.age >= 18) facialHair = rng.weighted([['', 58], ['light stubble', 15], ['a full beard', 12], ['a mustache', 9], ['a goatee', 6]] as [string, number][]) || undefined;
  if (facialHair && /gray|white|silver|salt/.test(hairColor)) facialHair = `a graying ${facialHair.replace(/^an? /, '')}`;
  const glasses = rng.chance(0.12 + Math.max(0, p.age - 20) * 0.006);
  const drawnBuild = rng.weighted([['slim', 30], ['average', 45], c.heavyBuild] as [string, number][]);
  const build = REDO[faceId]?.build ?? drawnBuild;
  const eyes = e.eyeColors ? rng.weighted(e.eyeColors) : 'brown';
  const extras: string[] = [];
  if (rng.chance(0.08)) extras.push('dimples');
  if (e.id === 'white' && rng.chance(0.12)) extras.push('freckles');
  if (rng.chance(0.05)) extras.push('a small mole on one cheek');
  if (female && !scarf && rng.chance(0.4)) extras.push(rng.pick(['small stud earrings', 'small hoop earrings', 'pearl earrings']));
  if (p.age >= 60) extras.push('natural wrinkles and age lines');
  const expression = rng.weighted([['a slight closed-mouth smile', 45], ['a warm smile', 30], ['a neutral relaxed expression', 25]] as [string, number][]);
  const clothing = rng.pick(Array.isArray(c.clothing) ? c.clothing : c.clothing[p.gender]);
  const redo = REDO[faceId];
  if (redo) facialHair = redo.facialHair;
  const parts = [
    `Photorealistic studio headshot of ${/^(8|18$)/.test(String(p.age)) && c.region !== 'usa' && c.region !== 'philippines' ? 'an' : 'a'} ${p.age}-year-old ${e.faceDesc} ${noun} with ${build === 'average' ? 'an' : 'a'} ${build} build`,
    c.distinctFeatures || redo?.features ? `with distinctive, ordinary looks: ${redo?.features ?? features(faceId)}` : undefined,
    redo?.hair ?? hair, `${eyes} eyes`,
    facialHair, glasses ? rng.pick(['thin metal-framed glasses', 'dark rectangular glasses', 'round tortoiseshell glasses']) : undefined,
    extras.length ? extras.join(', ') : undefined,
    `wearing ${redo?.clothing ?? clothing}`, expression,
    'looking straight at the camera, head and shoulders centered, plain light warm-gray backdrop, soft even studio lighting, natural skin texture, sharp focus, 85mm portrait photograph',
  ].filter(Boolean);
  const band = p.age < 20 ? '12-19' : `${Math.floor(p.age / 10) * 10}-${Math.floor(p.age / 10) * 10 + 9}`;
  const seed = Math.floor(rng.next() * 2 ** 31) + (redo ? redo.take ?? 1 : 0);
  return {
    face: {
      id: faceId, region: c.region, gender: p.gender, age: p.age,
      attrs: { ageBand: band, ethnicity: e.id, hairColor, hairLength, facialHair, glasses, build, ...redo?.attrs },
      images: [{ id: `${faceId}-headshot`, kind: 'headshot', file: `${c.region}/${faceId}-headshot.webp`, minDifficulty: 0 }],
    },
    spec: { faceId, region: c.region, seed, prompt: parts.join(', '), width: 832, height: 1024 },
  };
}

// ---------- main ----------
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const countArg = process.argv.indexOf('--count');
  const count = countArg > 0 ? Number(process.argv[countArg + 1]) : 200;
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const bank: ContentBank = { version: 1, generatedAt: new Date().toISOString().slice(0, 10), regions: [], identities: [], faces: [] };
  const specs: FaceSpec[] = [];
  for (const region of REGIONS) {
    const out = generateRegion(region, count);
    bank.regions.push(region.region);
    bank.identities.push(...out.identities);
    bank.faces.push(...out.faces);
    specs.push(...out.specs);
  }
  const report = checkBank(bank);
  console.log(report.summary.join('\n'));
  if (report.errors.length) {
    console.error(`\n${report.errors.length} rule violations:\n${report.errors.slice(0, 40).join('\n')}`);
    process.exit(1);
  }
  mkdirSync(resolve(root, 'public/content'), { recursive: true });
  writeFileSync(resolve(root, 'public/content/bank.json'), JSON.stringify(bank));
  mkdirSync(resolve(root, 'tools/faces'), { recursive: true });
  writeFileSync(resolve(root, 'tools/faces/specs.json'), JSON.stringify(specs, null, 1));
  console.log(`\nWrote ${bank.identities.length} identities and ${specs.length} face specs.`);
}
