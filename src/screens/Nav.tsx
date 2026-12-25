import { PEOPLE_ON } from '../store/app';
import type { Page } from './Menu';

const PAGES: Page[] = PEOPLE_ON ? ['menu', 'people', 'stats', 'rewards'] : ['menu', 'stats', 'rewards'];

export function Nav({ current, onNav, class: cls }: { current: Page; onNav: (p: Page) => void; class?: string }) {
  return (
    <nav aria-label="Main" class={`main ${cls ?? ''}`}>
      {PAGES.map((p) => (
        <button type="button" class="sc" aria-current={p === current ? 'page' : undefined} onClick={() => p !== current && onNav(p)}>{p}</button>
      ))}
    </nav>
  );
}
