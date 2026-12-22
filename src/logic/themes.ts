/** Color schemes and background patterns, unlocked at lifetime-point milestones. */
export interface Scheme {
  id: string; name: string; unlockAt: number;
  vars: Record<string, string>;
  swatch: [string, string, string];
}

const base = (v: {
  paper: string; card: string; ink: string; gold: string; goldDark: string; muted: string;
  rule: string; ruleLight: string; slot: string; future: string; goldRgb: string; onInk: string;
}) => ({
  '--paper': v.paper, '--card': v.card, '--ink': v.ink, '--gold': v.gold, '--gold-dark': v.goldDark, '--muted': v.muted,
  '--rule': v.rule, '--rule-light': v.ruleLight, '--slot': v.slot, '--future': v.future, '--gold-rgb': v.goldRgb, '--on-ink': v.onInk,
});

export const SCHEMES: Scheme[] = [
  { id: 'ivory', name: 'Ivory & Gold', unlockAt: 0, swatch: ['#F7F3EA', '#1B2333', '#A8873A'],
    vars: base({ paper: '#F7F3EA', card: '#FBF8F1', ink: '#1B2333', gold: '#A8873A', goldDark: '#7A5F22', muted: '#5A5E68',
      rule: '#D9CBA6', ruleLight: '#E4DAC2', slot: '#E9E1CF', future: '#CFC2A0', goldRgb: '168,135,58', onInk: '#F7F3EA' }) },
  { id: 'midnight', name: 'Midnight', unlockAt: 2500, swatch: ['#141B2B', '#C9A85A', '#EDE6D6'],
    vars: base({ paper: '#141B2B', card: '#1A2335', ink: '#EDE6D6', gold: '#C9A85A', goldDark: '#D9BE7E', muted: '#A7A9B0',
      rule: '#3B4359', ruleLight: '#2C3447', slot: '#222B3E', future: '#4B536A', goldRgb: '201,168,90', onInk: '#141B2B' }) },
  { id: 'emerald', name: 'Emerald Salon', unlockAt: 7500, swatch: ['#1F3B32', '#B89650', '#F1EBDD'],
    vars: base({ paper: '#F1EBDD', card: '#F7F2E7', ink: '#1F3B32', gold: '#B89650', goldDark: '#755C24', muted: '#53605A',
      rule: '#D5C9A9', ruleLight: '#E2D9C2', slot: '#E4DCC8', future: '#CABD9C', goldRgb: '184,150,80', onInk: '#F1EBDD' }) },
  { id: 'rose', name: 'Rose & Copper', unlockAt: 15000, swatch: ['#F4E7E1', '#4A2C2A', '#B4703F'],
    vars: base({ paper: '#F4E7E1', card: '#F9F0EB', ink: '#4A2C2A', gold: '#B4703F', goldDark: '#8A4A22', muted: '#6E5A57',
      rule: '#E2C6B7', ruleLight: '#EBD6CB', slot: '#EADBD2', future: '#D8BBAA', goldRgb: '180,112,63', onInk: '#F4E7E1' }) },
];

export interface Pattern { id: string; name: string; unlockAt: number; css: (alpha: number) => string; size?: string }

const g = (a: number) => `rgba(var(--gold-rgb),${a})`;
export const PATTERNS: Pattern[] = [
  { id: 'lattice', name: 'Lattice', unlockAt: 0,
    css: (k) => `repeating-linear-gradient(60deg,${g(0.09 * k)} 0 1px,transparent 1px 30px),repeating-linear-gradient(-60deg,${g(0.09 * k)} 0 1px,transparent 1px 30px),repeating-linear-gradient(90deg,${g(0.05 * k)} 0 1px,transparent 1px 30px)` },
  { id: 'sunburst', name: 'Sunburst', unlockAt: 1000,
    css: (k) => `repeating-conic-gradient(from -90deg at 50% 100%,${g(0.1 * k)} 0 1deg,transparent 1deg 10deg)` },
  { id: 'pinstripe', name: 'Pinstripe', unlockAt: 4000,
    css: (k) => `repeating-linear-gradient(90deg,${g(0.1 * k)} 0 1px,transparent 1px 8px,${g(0.05 * k)} 8px 9px,transparent 9px 16px)` },
  { id: 'vines', name: 'Nouveau Vines', unlockAt: 10000, size: '64px 64px',
    css: (k) => `radial-gradient(circle at 25% 60%,transparent 9px,${g(0.1 * k)} 9px 10px,transparent 10px),radial-gradient(circle at 70% 40%,transparent 12px,${g(0.1 * k)} 12px 13px,transparent 13px)` },
];

/** One entry on the Rewards page, whichever kind it is. */
export interface Reward { kind: 'scheme' | 'pattern'; id: string; name: string; unlockAt: number }

/** Everything that has to be earned, cheapest first. */
export const REWARDS: Reward[] = [
  ...SCHEMES.map((s) => ({ kind: 'scheme' as const, id: s.id, name: s.name, unlockAt: s.unlockAt })),
  ...PATTERNS.map((p) => ({ kind: 'pattern' as const, id: p.id, name: p.name, unlockAt: p.unlockAt })),
].filter((r) => r.unlockAt > 0).sort((a, b) => a.unlockAt - b.unlockAt);

export const unlockedRewards = (lifetime: number) => REWARDS.filter((r) => lifetime >= r.unlockAt);

/** Unlocked rewards whose notice has not been shown yet, cheapest first. */
export const newUnlocks = (lifetime: number, announced: string[]) =>
  unlockedRewards(lifetime).filter((r) => !announced.includes(r.id));

export function applyTheme(schemeId: string, patternId: string) {
  const s = SCHEMES.find((x) => x.id === schemeId) ?? SCHEMES[0];
  const p = PATTERNS.find((x) => x.id === patternId) ?? PATTERNS[0];
  const root = document.documentElement;
  for (const [k, v] of Object.entries(s.vars)) root.style.setProperty(k, v);
  root.style.setProperty('--pattern', p.css(1));
  root.style.setProperty('--pattern-size', p.size ?? 'auto');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', s.vars['--paper']);
}
