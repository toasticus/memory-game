/** Color schemes and background patterns, unlocked at lifetime-point milestones. */
export interface Scheme {
  id: string; name: string; unlockAt: number;
  vars: Record<string, string>;
  swatch: [string, string, string];
  /** Pattern lines are drawn in the gold color unless the scheme gives its own color and strength. */
  pattern?: { rgb: string; strength: number };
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
  { id: 'porcelain', name: 'Porcelain', unlockAt: 100, swatch: ['#F3F6FA', '#17326B', '#4C74B8'],
    vars: base({ paper: '#F3F6FA', card: '#FBFCFE', ink: '#17326B', gold: '#4C74B8', goldDark: '#2F5599', muted: '#55617A',
      rule: '#C2CFE4', ruleLight: '#D8E1EF', slot: '#E1E8F2', future: '#B0C1DC', goldRgb: '76,116,184', onInk: '#F3F6FA' }) },
  { id: 'wisteria', name: 'Wisteria', unlockAt: 500, swatch: ['#EFE8F3', '#3B2150', '#8E62A8'],
    vars: base({ paper: '#EFE8F3', card: '#F7F2F9', ink: '#3B2150', gold: '#8E62A8', goldDark: '#6F4389', muted: '#665872',
      rule: '#D3C2DD', ruleLight: '#E2D6E9', slot: '#E3D8E9', future: '#C4AFD1', goldRgb: '142,98,168', onInk: '#EFE8F3' }) },
  { id: 'gilded', name: 'Gilded', unlockAt: 1750, swatch: ['#E8D3A0', '#2E1A0E', '#FFFFFF'], pattern: { rgb: '255,255,255', strength: 4.2 },
    vars: base({ paper: '#E8D3A0', card: '#F3E5C2', ink: '#2E1A0E', gold: '#8A6420', goldDark: '#6B4A12', muted: '#5F4A33',
      rule: '#C9AE72', ruleLight: '#D9C38E', slot: '#DFC992', future: '#BC9F62', goldRgb: '138,100,32', onInk: '#F7ECD2' }) },
  { id: 'midnight', name: 'Midnight', unlockAt: 2500, swatch: ['#141B2B', '#C9A85A', '#EDE6D6'],
    vars: base({ paper: '#141B2B', card: '#1A2335', ink: '#EDE6D6', gold: '#C9A85A', goldDark: '#D9BE7E', muted: '#A7A9B0',
      rule: '#3B4359', ruleLight: '#2C3447', slot: '#222B3E', future: '#4B536A', goldRgb: '201,168,90', onInk: '#141B2B' }) },
  { id: 'walnut', name: 'Walnut', unlockAt: 5000, swatch: ['#2C1B12', '#DDC284', '#FFFFFF'], pattern: { rgb: '230,205,145', strength: 1.25 },
    vars: base({ paper: '#2C1B12', card: '#38241A', ink: '#FFFFFF', gold: '#DDC284', goldDark: '#E8D29C', muted: '#CDBFB4',
      rule: '#5E4535', ruleLight: '#482F22', slot: '#432C20', future: '#7A5E4B', goldRgb: '221,194,132', onInk: '#2C1B12' }) },
  { id: 'emerald', name: 'Emerald Salon', unlockAt: 7500, swatch: ['#1F3B32', '#B89650', '#F1EBDD'],
    vars: base({ paper: '#F1EBDD', card: '#F7F2E7', ink: '#1F3B32', gold: '#B89650', goldDark: '#755C24', muted: '#53605A',
      rule: '#D5C9A9', ruleLight: '#E2D9C2', slot: '#E4DCC8', future: '#CABD9C', goldRgb: '184,150,80', onInk: '#F1EBDD' }) },
  { id: 'rose', name: 'Rose & Copper', unlockAt: 15000, swatch: ['#F4E7E1', '#4A2C2A', '#B4703F'],
    vars: base({ paper: '#F4E7E1', card: '#F9F0EB', ink: '#4A2C2A', gold: '#B4703F', goldDark: '#8A4A22', muted: '#6E5A57',
      rule: '#E2C6B7', ruleLight: '#EBD6CB', slot: '#EADBD2', future: '#D8BBAA', goldRgb: '180,112,63', onInk: '#F4E7E1' }) },
  { id: 'opera', name: 'Opera House', unlockAt: 20000, swatch: ['#5A0F18', '#C79A45', '#FFF3D6'], pattern: { rgb: '190,146,62', strength: 1.7 },
    vars: base({ paper: '#5A0F18', card: '#681621', ink: '#FFF3D6', gold: '#C79A45', goldDark: '#E6C27A', muted: '#E0C3AE',
      rule: '#8C3A3C', ruleLight: '#7A2A30', slot: '#74222B', future: '#A3574F', goldRgb: '199,154,69', onInk: '#5A0F18' }) },
  { id: 'peacock', name: 'Peacock', unlockAt: 25000, swatch: ['#0F3036', '#D08B57', '#F1E6D3'],
    vars: base({ paper: '#0F3036', card: '#143A41', ink: '#F1E6D3', gold: '#D08B57', goldDark: '#E5AB7C', muted: '#A9BDBC',
      rule: '#2F5B61', ruleLight: '#21494F', slot: '#1B434A', future: '#47757A', goldRgb: '208,139,87', onInk: '#0F3036' }) },
];

export interface Pattern {
  id: string; name: string; unlockAt: number;
  /** The background image at a strength (1 behind the app, more on small samples) in an "r,g,b" line color. */
  css: (k: number, rgb: string) => string;
  size?: string;
  /** Size on the Rewards page's small sample, where it differs. */
  sampleSize?: string;
}

// Drawn patterns are SVG images, which can't read the page's color variables, so the color is written in.
const svg = (w: number, h: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`)}")`;
const line = (rgb: string, a: number) =>
  `fill='none' stroke='rgb(${rgb})' stroke-opacity='${Math.min(1, a).toFixed(3)}' stroke-linecap='round' stroke-linejoin='round'`;

/** Three arcs joined by ribs, standing on (x, y). */
function fan(x: number, y: number) {
  let d = '';
  for (const r of [28, 22, 7]) d += `M${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}`;
  for (let deg = 20; deg < 180; deg += 20) {
    const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
    d += `M${(x + 7 * c).toFixed(1)} ${(y - 7 * s).toFixed(1)}L${(x + 22 * c).toFixed(1)} ${(y - 22 * s).toFixed(1)}`;
  }
  return d;
}
/** A four-pointed star, r tall and q wide from its center. */
const star = (x: number, y: number, r: number, q: number) =>
  `M${x} ${y - r}Q${x} ${y} ${x + q} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - q} ${y}Q${x} ${y} ${x} ${y - r}Z`;
const GINKGO = 'M0 34C-2 24 1 16 0 8C-9 9 -20 4 -25 -5C-22 -16 -12 -23 -2 -21C-1 -17 -1 -13 0 -9C1 -13 1 -17 3 -21C13 -23 22 -15 25 -5C20 4 9 9 0 8'
  + 'M0 6L-17 -7M0 6L-11 -14M0 6L-5 -17M0 6L17 -7M0 6L11 -14M0 6L6 -17';

export const PATTERNS: Pattern[] = [
  { id: 'lattice', name: 'Lattice', unlockAt: 0,
    css: (k, c) => `repeating-linear-gradient(60deg,rgba(${c},${0.09 * k}) 0 1px,transparent 1px 30px),repeating-linear-gradient(-60deg,rgba(${c},${0.09 * k}) 0 1px,transparent 1px 30px),repeating-linear-gradient(90deg,rgba(${c},${0.05 * k}) 0 1px,transparent 1px 30px)` },
  { id: 'fans', name: 'Deco Fans', unlockAt: 100, size: '56px 56px', sampleSize: '42px 42px',
    css: (k, c) => svg(56, 56, `<path d='${fan(28, 28)}${fan(0, 56)}${fan(56, 56)}' ${line(c, 0.17 * k)}/>`) },
  { id: 'chevron', name: 'Chevron', unlockAt: 250, size: '48px 36px', sampleSize: '32px 24px',
    css: (k, c) => svg(48, 36, `<path d='M-2 25.5L24 6L50 25.5M-2 61.5L24 42L50 61.5M-2 -10.5L24 -30L50 -10.5' ${line(c, 0.24 * k)}/>`
      + `<path d='M-2 31.5L24 12L50 31.5M-2 -4.5L24 -24L50 -4.5M-2 37.5L24 18L50 37.5M-2 1.5L24 -18L50 1.5' ${line(c, 0.13 * k)}/>`) },
  { id: 'sunburst', name: 'Sunburst', unlockAt: 1000,
    css: (k, c) => `repeating-conic-gradient(from -90deg at 50% 100%,rgba(${c},${0.1 * k}) 0 1deg,transparent 1deg 10deg)` },
  { id: 'pinstripe', name: 'Pinstripe', unlockAt: 4000,
    css: (k, c) => `repeating-linear-gradient(90deg,rgba(${c},${0.1 * k}) 0 1px,transparent 1px 8px,rgba(${c},${0.05 * k}) 8px 9px,transparent 9px 16px)` },
  { id: 'starlight', name: 'Starlight', unlockAt: 6000, size: '96px 96px', sampleSize: '56px 56px',
    css: (k, c) => svg(96, 96, `<g fill='rgb(${c})' fill-opacity='${Math.min(1, 0.26 * k).toFixed(3)}'>`
      + `<path d='${star(24, 26, 15, 10)}${star(72, 72, 10, 7)}${star(76, 18, 5, 4)}${star(26, 78, 5, 4)}'/>`
      + `<circle cx='50' cy='46' r='1.3'/><circle cx='8' cy='56' r='1.1'/><circle cx='50' cy='8' r='1.1'/><circle cx='88' cy='44' r='1.3'/><circle cx='46' cy='90' r='1.1'/></g>`) },
  { id: 'vines', name: 'Nouveau Vines', unlockAt: 10000, size: '64px 64px', sampleSize: '32px 32px',
    css: (k, c) => `radial-gradient(circle at 25% 60%,transparent 9px,rgba(${c},${0.1 * k}) 9px 10px,transparent 10px),radial-gradient(circle at 70% 40%,transparent 12px,rgba(${c},${0.1 * k}) 12px 13px,transparent 13px)` },
  { id: 'ginkgo', name: 'Ginkgo Leaves', unlockAt: 12500, size: '120px 120px', sampleSize: '60px 60px',
    css: (k, c) => svg(120, 120, `<g ${line(c, 0.2 * k)}><path transform='translate(32 34) rotate(-24)' d='${GINKGO}'/>`
      + `<path transform='translate(90 90) rotate(32) scale(.86)' d='${GINKGO}'/></g>`) },
];

/** A pattern in a scheme's colors, as the app's background. */
export const patternCss = (p: Pattern, s: Scheme) => p.css(s.pattern?.strength ?? 1, s.pattern?.rgb ?? s.vars['--gold-rgb']);
/** The same, bolder, for small samples. */
export const patternSample = (p: Pattern, s: Scheme) => p.css(3.2 * Math.min(2, s.pattern?.strength ?? 1), s.pattern?.rgb ?? s.vars['--gold-rgb']);

/** One entry on the Rewards page, whichever kind it is. */
export interface Reward { kind: 'scheme' | 'pattern'; id: string; name: string; unlockAt: number }

/** Everything that has to be earned, cheapest first. */
export const REWARDS: Reward[] = [
  ...SCHEMES.map((s) => ({ kind: 'scheme' as const, id: s.id, name: s.name, unlockAt: s.unlockAt })),
  ...PATTERNS.map((p) => ({ kind: 'pattern' as const, id: p.id, name: p.name, unlockAt: p.unlockAt })),
].filter((r) => r.unlockAt > 0).sort((a, b) => a.unlockAt - b.unlockAt);

/** Rewards that existed before unlock notices did; anyone who had earned these isn't told again. */
export const BEFORE_NOTICES = ['sunburst', 'midnight', 'pinstripe', 'emerald', 'vines', 'rose'];

export const unlockedRewards = (lifetime: number) => REWARDS.filter((r) => lifetime >= r.unlockAt);

/** Unlocked rewards whose notice has not been shown yet, cheapest first. */
export const newUnlocks = (lifetime: number, announced: string[]) =>
  unlockedRewards(lifetime).filter((r) => !announced.includes(r.id));

/** The scheme on screen now: the one being previewed, or else the saved one. */
export const shownScheme = (settings: { scheme: string }, preview: Reward | null) => {
  const id = preview?.kind === 'scheme' ? preview.id : settings.scheme;
  return SCHEMES.find((s) => s.id === id) ?? SCHEMES[0];
};

export function applyTheme(schemeId: string, patternId: string) {
  const s = SCHEMES.find((x) => x.id === schemeId) ?? SCHEMES[0];
  const p = PATTERNS.find((x) => x.id === patternId) ?? PATTERNS[0];
  const root = document.documentElement;
  for (const [k, v] of Object.entries(s.vars)) root.style.setProperty(k, v);
  root.style.setProperty('--pattern', patternCss(p, s));
  root.style.setProperty('--pattern-size', p.size ?? 'auto');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', s.vars['--paper']);
}
