/** Line icons from the mock-ups. Decorative unless labelled. */
import type { ActivityId } from '../model/types';

const ink = 'var(--ink)', gold = 'var(--gold)';

export function ActivityIcon({ id }: { id: ActivityId }) {
  const common = { width: 40, height: 40, viewBox: '0 0 46 46', 'aria-hidden': true as const, style: { flex: 'none' } };
  switch (id) {
    case 'sprint':
      return <svg {...common}><rect x="7" y="4" width="32" height="38" fill="none" stroke={ink} stroke-width="1.3" /><rect x="10" y="7" width="26" height="32" fill="none" stroke={gold} stroke-width="1" /><ellipse cx="23" cy="19" rx="5.5" ry="7" fill="none" stroke={ink} stroke-width="1.3" /><path d="M13 36C14 30 18 28.5 23 28.5S32 30 33 36" fill="none" stroke={ink} stroke-width="1.3" stroke-linecap="round" /></svg>;
    case 'name-face':
      return <svg {...common}><path d="M5 7H15.5V21H5ZM17.8 7H28.3V21H17.8ZM30.5 7H41V21H30.5ZM5 25H15.5V39H5ZM30.5 25H41V39H30.5Z" fill="none" stroke={ink} stroke-width="1.2" /><rect x="17.8" y="25" width="10.5" height="14" fill="none" stroke={gold} stroke-width="2.2" /><ellipse cx="23" cy="30" rx="2.2" ry="2.8" fill={gold} /><path d="M19.5 37.5C20 35 21.5 34.3 23 34.3S26 35 26.5 37.5" fill={gold} /></svg>;
    case 'hidden-sums':
      return <svg {...common}><rect x="6" y="6" width="34" height="34" fill="none" stroke={ink} stroke-width="1.3" /><path d="M17.3 6V40M28.7 6V40M6 17.3H40M6 28.7H40" stroke={ink} stroke-width="1" /><path d="M9 37L37 9" stroke={gold} stroke-width="2" stroke-linecap="round" /></svg>;
    case 'food-chain':
      return <svg {...common}><path d="M6 14V40H40V14" fill="none" stroke={ink} stroke-width="1.3" /><path d="M17.3 14V40M28.7 14V40M6 31.3H40M17.3 22.7H28.7" stroke={ink} stroke-width="1" /><rect x="19.5" y="25" width="7" height="4.5" fill={gold} /><path d="M23 3V10M19.5 7L23 10.5L26.5 7" fill="none" stroke={gold} stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>;
    case 'hidden-pipes':
      return <svg {...common}><rect x="6" y="6" width="34" height="34" fill="none" stroke={ink} stroke-width="1.3" /><path d="M6 18H16Q18 18 18 20V40M28 40V20Q28 8 16 8H6" fill="none" stroke={ink} stroke-width="1.2" /><path d="M6 13H15Q23 13 23 21V40" fill="none" stroke={gold} stroke-width="3" /></svg>;
    case 'heros-journey':
      return <svg {...common}><path d="M10 24C10 12 15 7 23 7S36 12 36 24V34L28 41H18L10 34Z" fill="none" stroke={ink} stroke-width="1.3" stroke-linejoin="round" /><path d="M13.5 21H32.5V25.500H25.300V36H20.700V25.500H13.500Z" fill="none" stroke={ink} stroke-width="1.2" stroke-linejoin="round" /><path d="M23 7C22 2 28 .8 34 2.500C31.5 4 31.5 6 33 8" fill="none" stroke={gold} stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>;
    case 'animal-kingdom':
      return <svg {...common}><rect x="6" y="6" width="34" height="34" fill="none" stroke={ink} stroke-width="1.3" /><ellipse cx="14.5" cy="22" rx="2.6" ry="3.6" transform="rotate(-24 14.5 22)" fill="none" stroke={ink} stroke-width="1.2" /><ellipse cx="19.8" cy="16" rx="2.7" ry="4" transform="rotate(-8 19.8 16)" fill="none" stroke={ink} stroke-width="1.2" /><ellipse cx="26.2" cy="16" rx="2.7" ry="4" transform="rotate(8 26.2 16)" fill="none" stroke={ink} stroke-width="1.2" /><ellipse cx="31.5" cy="22" rx="2.6" ry="3.6" transform="rotate(24 31.5 22)" fill="none" stroke={ink} stroke-width="1.2" /><path d="M23 23.5C27 23.5 30.5 28 30.5 31.5C30.5 35.5 26 34 23 34S15.5 35.5 15.5 31.5C15.5 28 19 23.5 23 23.5Z" fill={gold} /></svg>;
  }
}

export function Check({ size = 30, draw = false, label = 'Done' }: { size?: number; draw?: boolean; label?: string }) {
  return (
    <svg width={size} height={size * 0.8} viewBox="0 0 30 24" role="img" aria-label={label} class={draw ? 'check-draw' : undefined} style={{ flex: 'none' }}>
      <path d="M2 13C6 16 9 19 11 22C16 12 21 6 28 2" fill="none" stroke={gold} stroke-width="2.4" stroke-linecap="round" />
    </svg>
  );
}

export function Ornament() {
  return (
    <svg width="180" height="14" viewBox="0 0 180 14" aria-hidden="true">
      <path d="M0 7H74M106 7H180" stroke={gold} stroke-width="1" /><path d="M90 1L96 7L90 13L84 7Z" fill="none" stroke={gold} /><path d="M78 7H84M96 7H102" stroke={gold} />
    </svg>
  );
}

export function Chevron() {
  return <svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true"><path d="M8 2L3 7L8 12" fill="none" stroke="var(--muted)" stroke-width="1.4" /></svg>;
}

export function Stopwatch() {
  return <svg width="16" height="18" viewBox="0 0 15 16" aria-hidden="true" style={{ flex: 'none' }}><circle cx="7.5" cy="9" r="6" fill="none" stroke={gold} stroke-width="1.2" /><path d="M7.5 9V5.5M5.5 1.2H9.5" stroke={ink} stroke-width="1.2" stroke-linecap="round" /></svg>;
}

export function Diamond({ filled }: { filled: boolean }) {
  return <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 0.5L9.5 5L5 9.5L0.5 5Z" fill={filled ? gold : 'none'} stroke={gold} /></svg>;
}

export function Lock() {
  return <svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true"><rect x="1.5" y="7" width="11" height="8" fill="none" stroke="var(--muted)" stroke-width="1.2" /><path d="M4 7V4.5a3 3 0 0 1 6 0V7" fill="none" stroke="var(--muted)" stroke-width="1.2" /></svg>;
}

export function Flag({ fill = 'none' }: { fill?: string }) {
  return <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 13V1.5M3 2H11L9 5L11 8H3" fill={fill} stroke={ink} stroke-width="1.2" /></svg>;
}
