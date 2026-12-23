import { useEffect, useRef, useState } from 'preact/hooks';
import { ClueInput } from '../components/ClueInput';
import { CountryFlag } from '../components/CountryFlag';
import { Flag } from '../components/icons';
import { Portrait } from '../components/Portrait';
import { imageUrl } from '../data/bank';
import { displayName } from '../logic/names';
import { newPerson } from '../logic/schedule';
import type { Identity, Person } from '../model/types';
import { REGION_NAMES, useApp } from '../store/app';
import { FactList } from './recall';

/** Meet: face, name, all six facts, and a clue of your own. Variants and flags show when a face has them. */
export function Meet({ queue, onBack, onPersonDone, onFinish }: {
  queue: Identity[]; onBack: () => void; onPersonDone: (p: Person) => void; onFinish: (met: Person[]) => void;
}) {
  const app = useApp();
  const [i, setI] = useState(0);
  const [met, setMet] = useState<Person[]>([]);
  const [focus, setFocus] = useState(0);
  const [flagged, setFlagged] = useState<string[]>([]);
  const top = useRef<HTMLDivElement>(null);

  const id = queue[i];
  const face = app.bank.face.get(id.faceId);
  const images = face?.images ?? [];
  const name = displayName(id);

  useEffect(() => { top.current?.scrollIntoView({ block: 'start' }); }, [i]);

  const next = (clue: string | undefined) => {
    const p: Person = { ...newPerson(id, app.day), hookNote: clue, flaggedImageIds: flagged };
    onPersonDone(p);
    const all = [...met, p];
    setMet(all);
    if (i + 1 >= queue.length) onFinish(all);
    else { setI(i + 1); setFocus(0); setFlagged([]); }
  };
  const focusImg = images[focus];
  const focusFlagged = focusImg ? flagged.includes(focusImg.id) : false;

  return (
    <div class="screen fade-in" ref={top} style={{ padding: '20px 22px 22px', gap: '12px' }}>
      <div class="meet-top">
        <button type="button" aria-label="Back to menu" onClick={onBack} style={{ width: '44px', height: '44px', display: 'flex', alignItems: 'center', border: 'none', background: 'none', padding: 0 }}>
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M14 4L6 11L14 18" fill="none" stroke="var(--ink)" stroke-width="1.5" /></svg>
        </button>
        <span class="sc" style={{ fontSize: '16px' }}>meet · {i + 1} of {queue.length}</span>
        <span class="meet-flag"><CountryFlag region={id.region} width={33} label={REGION_NAMES[id.region]} /></span>
      </div>
      <div class="progress"><div style={{ width: `${((i + 1) / queue.length) * 100}%` }} /></div>

      <div key={id.id} class="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <h1 class="meet-name">{name} {id.lastName}</h1>
          {id.nickname && <span class="center muted" style={{ fontSize: '15px', fontStyle: 'italic', marginTop: '-4px' }}>Goes by {id.nickname}; full first name {id.firstName}</span>}
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', justifyContent: 'center' }}>
          <Portrait face={face} image={focusImg} small alt={`${name} ${id.lastName}`} />
          {images.length > 1 && (
            <div class="variants" role="group" aria-label={`Pictures of ${name}`}>
              {images.map((im, k) => (
                <button type="button" aria-label={`${im.kind}${flagged.includes(im.id) ? ', flagged' : ''}`} aria-pressed={k === focus} onClick={() => setFocus(k)}
                  style={{ opacity: flagged.includes(im.id) ? 0.45 : 1 }}>
                  <img src={imageUrl(im.file)} alt="" />
                  {flagged.includes(im.id) && <span style={{ position: 'absolute', top: '3px', right: '3px' }}><Flag fill="var(--paper)" /></span>}
                </button>
              ))}
            </div>
          )}
        </div>

        {images.length > 1 && focus > 0 && (
          <button type="button" class="btn-line" style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: '8px', minHeight: '44px', fontSize: '16px' }}
            onClick={() => setFlagged(focusFlagged ? flagged.filter((x) => x !== focusImg.id) : [...flagged, focusImg.id])}>
            <Flag /><span>{focusFlagged ? 'Unflag this picture' : "Doesn't look like them"}</span>
          </button>
        )}

        <FactList facts={id.facts} />
        <ClueInput key={id.id} identity={id} onSave={next} saveLabel={i + 1 >= queue.length ? 'Start the round' : 'Next person'} />
      </div>
    </div>
  );
}
