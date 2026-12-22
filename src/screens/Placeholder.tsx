import { Ornament } from '../components/icons';
import { useApp } from '../store/app';
import type { Page } from './Menu';
import { Nav } from './Nav';

/** The People page until the gallery arrives. */
export function Placeholder({ onNav }: { onNav: (p: Page) => void }) {
  const { people } = useApp();
  return (
    <div class="screen">
      <div class="page-head">
        <p class="sc">{people.length} met so far</p>
        <h1>People</h1>
        <Ornament />
      </div>
      <p class="center muted" style={{ fontStyle: 'italic', fontSize: '17px' }}>
        The People gallery arrives in a later update.
      </p>
      <Nav current="people" onNav={onNav} />
    </div>
  );
}
