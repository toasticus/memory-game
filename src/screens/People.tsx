import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Diamond, Ornament } from '../components/icons';
import { Portrait } from '../components/Portrait';
import { imageUrl } from '../data/bank';
import { displayName } from '../logic/names';
import { gallery, metDate, recordWith } from '../logic/people';
import type { Person, RegionId } from '../model/types';
import { PEOPLE_VERSION, REGION_NAMES, useApp } from '../store/app';
import type { Page } from './Menu';
import { Nav } from './Nav';
import { factText } from './recall';

/** Everyone you've met, in a grid of faces; tapping one opens that person's page. */
export function People({ onNav }: { onNav: (p: Page) => void }) {
  const app = useApp();
  const [regions, setRegions] = useState<RegionId[]>(app.bank.raw.regions);
  const [openId, setOpenId] = useState<string | null>(null);
  const gridScroll = useRef(0);

  // A person's page starts at the top; going back returns to the same place in the grid.
  useLayoutEffect(() => { window.scrollTo(0, openId ? 0 : gridScroll.current); }, [openId]);

  const person = app.people.find((p) => p.id === openId);
  if (person) return <PersonPage key={person.id} person={person} onBack={() => setOpenId(null)} onNav={onNav} />;

  const shown = gallery(app.bank, app.people, regions);
  const toggle = (r: RegionId) => setRegions(regions.includes(r) ? regions.filter((x) => x !== r) : [...regions, r]);
  return (
    <div class="screen">
      <div class="page-head">
        <p class="sc">{app.people.length} met so far</p>
        <h1>People <span class="card-ver">{PEOPLE_VERSION}</span></h1>
        <Ornament />
      </div>
      <div class="region-pick" role="group" aria-label="Regions shown">
        {app.bank.raw.regions.map((r) => (
          <button key={r} type="button" aria-pressed={regions.includes(r)} onClick={() => toggle(r)}>{REGION_NAMES[r]}</button>
        ))}
      </div>
      {shown.length ? (
        <div class="people-grid">
          {shown.map((p) => <Tile key={p.id} person={p} onOpen={() => { gridScroll.current = window.scrollY; setOpenId(p.id); }} />)}
        </div>
      ) : (
        <p class="center muted people-empty">
          {!app.people.length ? 'People appear here once you meet them.' : regions.length ? 'You haven’t met anyone from here yet.' : 'Turn on a region to see its people.'}
        </p>
      )}
      <Nav current="people" onNav={onNav} />
    </div>
  );
}

function Tile({ person, onOpen }: { person: Person; onOpen: () => void }) {
  const { bank } = useApp();
  const img = bank.face.get(person.faceId)?.images[0];
  const retired = person.status === 'retired';
  return (
    <button type="button" class={`person-tile${retired ? ' retired' : ''}`} onClick={onOpen}>
      <span class="person-face">{img && <img src={imageUrl(img.file)} alt="" loading="lazy" />}</span>
      <span class="person-name">{displayName(bank.identity.get(person.identityId)!)}</span>
      {retired && <span class="sc person-retired">retired</span>}
    </button>
  );
}

function PersonPage({ person, onBack, onNav }: { person: Person; onBack: () => void; onNav: (p: Page) => void }) {
  const app = useApp();
  const id = app.bank.identity.get(person.identityId)!;
  const name = displayName(id);
  const { right, asked } = recordWith(app.rounds, person.id);
  return (
    <div class="screen fade-in">
      <button type="button" class="back" onClick={onBack}>
        <svg width="16" height="16" viewBox="0 0 22 22" aria-hidden="true"><path d="M14 4L6 11L14 18" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>
        <span>All people</span>
      </button>
      <Portrait face={app.bank.face.get(person.faceId)} small alt={`${name} ${id.lastName}`} />
      <div>
        <h1 class="meet-name">{name} {id.lastName}</h1>
        {id.nickname && <p class="center muted person-goes-by">Goes by {id.nickname}; full first name {id.firstName}</p>}
      </div>
      <div class="meet-facts">
        {id.facts.map((f, k) => (
          <div key={f.id}>
            {k > 0 && <div class="clue-rule person-rule" />}
            <div class="clue"><Diamond filled /><span>{factText(app.bank, f)}</span></div>
          </div>
        ))}
      </div>
      <ClueField value={person.hookNote ?? ''} onSave={(hookNote) => app.upsertPeople([{ ...person, hookNote }])} />
      <p class="center muted person-record">
        Met {metDate(person.metDay, app.day)} · {asked ? `Correct ${right} of ${asked} ${asked === 1 ? 'time' : 'times'}` : 'Not asked about yet'}
        {person.status === 'retired' && ' · Retired'}
      </p>
      <Nav current="people" onNav={onNav} />
    </div>
  );
}

/** Your own clue for a person; Save appears once it's changed. */
function ClueField({ value, onSave }: { value: string; onSave: (text: string | undefined) => void }) {
  const [text, setText] = useState(value);
  const changed = text.trim() !== value;
  return (
    <form class="hooks" onSubmit={(e) => { e.preventDefault(); if (changed) onSave(text.trim() || undefined); (document.activeElement as HTMLElement | null)?.blur(); }}>
      <label class="sc muted" for="person-clue">your clue</label>
      <div class="person-clue">
        <input id="person-clue" class="note-input" type="text" autocomplete="off" value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Something that brings the name to mind" />
        {changed && <button type="submit" class="btn-line">Save</button>}
      </div>
    </form>
  );
}
