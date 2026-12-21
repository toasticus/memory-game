/** Line icons from the mock-ups. Decorative unless labelled. */
import type { ActivityId } from '../model/types';

const ink = 'var(--ink)', gold = 'var(--gold)';

export function ActivityIcon({ id }: { id: ActivityId }) {
  const common = { width: 40, height: 40, viewBox: '0 0 46 46', 'aria-hidden': true as const, style: { flex: 'none' } };
  switch (id) {
    case 'sprint':
      return <svg {...common}><circle cx="23" cy="26" r="16" fill="none" stroke={ink} stroke-width="1.3" /><circle cx="23" cy="26" r="12" fill="none" stroke={gold} stroke-width="1" /><path d="M23 26L23 16M23 26L30 30" stroke={ink} stroke-width="1.3" stroke-linecap="round" /><path d="M19 5H27M23 5V10M35 11L38 8" stroke={ink} stroke-width="1.3" stroke-linecap="round" /></svg>;
    case 'facts':
      return <svg {...common}><rect x="7" y="6" width="32" height="36" fill="none" stroke={ink} stroke-width="1.3" /><rect x="10" y="9" width="26" height="30" fill="none" stroke={gold} stroke-width="1" /><path d="M15 17H31M15 23H31M15 29H25" stroke={ink} stroke-width="1.3" stroke-linecap="round" /></svg>;
    case 'reverse':
      return <svg {...common}><path d="M9 20A14 14 0 0 1 35 15" fill="none" stroke={ink} stroke-width="1.3" /><path d="M35 6V15H26" fill="none" stroke={ink} stroke-width="1.3" /><path d="M37 26A14 14 0 0 1 11 31" fill="none" stroke={ink} stroke-width="1.3" /><path d="M11 40V31H20" fill="none" stroke={ink} stroke-width="1.3" /><path d="M23 18L28 23L23 28L18 23Z" fill="none" stroke={gold} /></svg>;
    case 'hidden-sums':
      return <svg {...common}><rect x="6" y="6" width="34" height="34" fill="none" stroke={ink} stroke-width="1.3" /><path d="M17.3 6V40M28.7 6V40M6 17.3H40M6 28.7H40" stroke={ink} stroke-width="1" /><path d="M9 37L37 9" stroke={gold} stroke-width="2" stroke-linecap="round" /></svg>;
    case 'food-chain':
      return <svg {...common}><path d="M6 14V40H40V14" fill="none" stroke={ink} stroke-width="1.3" /><path d="M17.3 14V40M28.7 14V40M6 31.3H40M17.3 22.7H28.7" stroke={ink} stroke-width="1" /><rect x="19.5" y="25" width="7" height="4.5" fill={gold} /><path d="M23 3V10M19.5 7L23 10.5L26.5 7" fill="none" stroke={gold} stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>;
    case 'hidden-pipes':
      return <svg {...common}><rect x="6" y="6" width="34" height="34" fill="none" stroke={ink} stroke-width="1.3" /><path d="M6 18H16Q18 18 18 20V40M28 40V20Q28 8 16 8H6" fill="none" stroke={ink} stroke-width="1.2" /><path d="M6 13H15Q23 13 23 21V40" fill="none" stroke={gold} stroke-width="3" /></svg>;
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

export function FaceGlyph() {
  return <svg width="22" height="26" viewBox="0 0 22 26" role="img" aria-label="Face" style={{ flex: 'none', marginTop: '1px' }}><ellipse cx="11" cy="11" rx="7" ry="8.5" fill="none" stroke={ink} stroke-width="1.2" /><path d="M2 25C3 20 7 18.5 11 18.5S19 20 20 25" fill="none" stroke={ink} stroke-width="1.2" /><path d="M8.5 10H8.6M13.4 10H13.5" stroke={ink} stroke-width="1.8" stroke-linecap="round" /></svg>;
}
