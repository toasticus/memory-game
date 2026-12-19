/** Renders the app icons from one SVG: npx tsx tools/icons.ts */
import { writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

function svg(inset: number) {
  const s = 512, a = inset, b = s - inset;
  const step = 34;
  const frame = (o: number) => `M${a + o} ${a + o + step}V${a + o}H${a + o + step}M${b - o - step} ${a + o}H${b - o}V${a + o + step}` +
    `M${b - o} ${b - o - step}V${b - o}H${b - o - step}M${a + o + step} ${b - o}H${a + o}V${b - o - step}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#1B2333"/>
  <rect x="${a + 18}" y="${a + 18}" width="${b - a - 36}" height="${b - a - 36}" fill="none" stroke="#A8873A" stroke-width="3"/>
  <path d="${frame(0)}" fill="none" stroke="#A8873A" stroke-width="3"/>
  <path d="M256 ${a + 6}L268 ${a + 18}L256 ${a + 30}L244 ${a + 18}Z" fill="#A8873A"/>
  <ellipse cx="256" cy="226" rx="${(b - a) * 0.13}" ry="${(b - a) * 0.16}" fill="none" stroke="#F7F3EA" stroke-width="7"/>
  <path d="M${256 - (b - a) * 0.27} ${b - 40}C${256 - (b - a) * 0.25} ${330} ${256 - (b - a) * 0.12} ${315} 256 ${315}S${256 + (b - a) * 0.25} ${330} ${256 + (b - a) * 0.27} ${b - 40}" fill="none" stroke="#F7F3EA" stroke-width="7"/>
</svg>`;
}

const out = 'public/icons';
writeFileSync(`${out}/icon.svg`, svg(56));
for (const [name, size, inset] of [['icon-192', 192, 56], ['icon-512', 512, 56], ['icon-maskable-512', 512, 110]] as const) {
  const png = new Resvg(svg(inset), { fitTo: { mode: 'width', value: size } }).render().asPng();
  writeFileSync(`${out}/${name}.png`, png);
}
console.log('icons written');
