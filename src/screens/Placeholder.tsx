import { Ornament } from '../components/icons';
import { useApp } from '../store/app';
import type { Page } from './Menu';
import { Nav } from './Nav';

export function Placeholder({ page, onNav }: { page: Page; onNav: (p: Page) => void }) {
  const { people } = useApp();
  return (
    <div class="screen">
      <div class="page-head">
        <p class="sc">{page === 'people' ? `${people.length} met so far` : 'your progress'}</p>
        <h1>{page === 'people' ? 'People' : 'Stats'}</h1>
        <Ornament />
      </div>
      <p class="center muted" style={{ fontStyle: 'italic', fontSize: '17px' }}>
        {page === 'people' ? 'The People gallery' : 'Trend charts and personal bests'} arrive in a later update.
      </p>
      <Nav current={page} onNav={onNav} />
    </div>
  );
}
