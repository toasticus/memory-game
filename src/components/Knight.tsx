const INK = '#1B2333', STEEL = '#CDD7E0', SHADE = '#93A2B1', BLUE = '#2460C4', GOLD = '#DDAE3F', SKIN = '#F1C9A5';

/** An outlined arm or leg. */
const Limb = ({ d }: { d: string }) => (
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d={d} stroke={INK} stroke-width="11.7" />
    <path d={d} stroke={STEEL} stroke-width="8" />
  </g>
);
const BOOT = 'M-6 -6H5V-1C10 -1 14 2 14 6H-6Z';

/** The hero of Hero's Journey, hands on hips. */
export function KnightFigure() {
  return (
    <svg viewBox="-2 -4 104 104" aria-hidden="true">
      <g stroke={INK} stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round">
        <path d="M36 44C24 56 20 74 17 89C28 85 38 88 50 86C62 88 72 85 83 89C80 74 76 56 64 44Z" fill={BLUE} />
        <Limb d="M43 70L39 86" />
        <Limb d="M57 70L61 86" />
        <path d={BOOT} transform="translate(38 90) scale(-1 1)" fill={SHADE} />
        <path d={BOOT} transform="translate(62 90)" fill={SHADE} />
        <path d="M35 46H65L63 67H37Z" fill={STEEL} />
        <path d="M50 48V63" stroke={SHADE} stroke-width="2.2" />
        <path d="M37 63H63V68H37Z" fill={GOLD} stroke-width="1.6" />
        <Limb d="M33 49L23 59L36 67" />
        <Limb d="M67 49L77 59L64 67" />
        <circle cx="33" cy="48" r="7" fill={STEEL} />
        <circle cx="67" cy="48" r="7" fill={STEEL} />
        <g transform="translate(50 29)">
          <path d="M-3 -16C-6 -25 0 -31 11 -30C8 -27 9 -24 11 -21C6 -22 3 -20 3 -16Z" fill={BLUE} />
          <path d="M-16 -1C-16 -13 -9 -18 0 -18S16 -13 16 -1V10C16 16 9 19 0 19S-16 16 -16 10Z" fill={STEEL} />
          <path d="M-11 -4H11V9C11 13 6 15 0 15S-11 13 -11 9Z" fill={SKIN} stroke-width="1.6" />
          <g stroke="none">
            <circle cx="-4.8" cy="1" r="1.9" fill={INK} />
            <circle cx="4.8" cy="1" r="1.9" fill={INK} />
            <path d="M0 6C-3 4.5 -7 5.5 -9 9C-5 10.5 -2 10 0 8.5C2 10 5 10.5 9 9C7 5.5 3 4.5 0 6Z" fill="#7A4A24" />
          </g>
          <path d="M-17 -5H17" stroke-width="2.4" />
        </g>
      </g>
    </svg>
  );
}

/** What is left of a defeated foe. */
export function Gravestone() {
  return (
    <svg class="hj-grave" viewBox="0 0 40 40" aria-hidden="true">
      <g stroke={INK} stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">
        <path d="M8 36V16C8 7 13 3 20 3S32 7 32 16V36Z" fill="#A9B4C0" />
        <path d="M28 36V16C28 9 25 5 20 3.2C27 3 32 7 32 16V36Z" fill="#8494A3" stroke="none" />
        <path d="M8 36V16C8 7 13 3 20 3S32 7 32 16V36Z" fill="none" />
        <path d="M19 10V24M14 15H24" stroke-width="2.6" />
        <path d="M26 27L23 30L25 33" fill="none" stroke-width="1.2" />
        <path d="M3 37C4 32 7 32 9 34C11 30 15 31 16 34C19 31 23 31 25 34C27 30 31 31 32 34C34 32 37 33 37 37Z" fill="#6F9A45" />
      </g>
    </svg>
  );
}

/** Drawn, because older phones have no axe emoji. */
export function Axe() {
  return (
    <svg class="hj-shovel" viewBox="0 0 40 40" aria-hidden="true">
      <g transform="rotate(38 20 20)" stroke={INK} stroke-width="1.5" stroke-linejoin="round">
        <rect x="18" y="-1" width="4.4" height="42" rx="2" fill="#B5793F" />
        <path d="M16.5 3H24V15H16.5C12 15 8 17.5 4.5 21C2.5 13 2.5 5 4.5 -3C8 0.5 12 3 16.5 3Z" fill="#A9B4C0" />
        <path d="M4.5 21C2.5 13 2.5 5 4.5 -3C5.6 -1.9 6.7 -0.9 7.8 0C6.6 6 6.6 12 7.8 18C6.7 18.9 5.6 19.9 4.5 21Z" fill="#E6ECF1" />
      </g>
    </svg>
  );
}

/** What is left of the trees he cut down. */
export function Stump() {
  return (
    <svg class="hj-stump" viewBox="0 0 100 100" aria-hidden="true">
      {[[33, 46, 1], [70, 58, 0.85], [42, 80, 0.95]].map(([x, y, s]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`} stroke="#4B3826" stroke-width="2.4">
          <path d="M-13 -8V8C-17 10 -18 12 -19 14C-9 11 9 11 19 14C18 12 17 10 13 8V-8Z" fill="#7A5A3C" />
          <ellipse cy="-8" rx="13" ry="6.5" fill="#D9B884" />
          <ellipse cy="-8" rx="6" ry="3" fill="none" stroke-width="1.6" />
        </g>
      ))}
    </svg>
  );
}

/** Drawn, because few phones have a shovel emoji yet. */
export function Shovel() {
  return (
    <svg class="hj-shovel" viewBox="0 0 40 40" aria-hidden="true">
      <g transform="rotate(45 20 20)" stroke={INK} stroke-width="1.5" stroke-linejoin="round">
        <rect x="14.5" y="-1.5" width="11" height="5.5" rx="2.5" fill="#B5793F" />
        <rect x="18" y="4" width="4" height="18" fill="#B5793F" />
        <path d="M12.5 21H27.5V32C27.5 37 23.5 40 20 42C16.5 40 12.5 37 12.5 32Z" fill="#A9B4C0" />
        <path d="M20 25V36" stroke="#6B7785" />
      </g>
    </svg>
  );
}
