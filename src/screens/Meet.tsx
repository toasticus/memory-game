import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Diamond, Flag } from '../components/icons';
import { Portrait } from '../components/Portrait';
import { imageUrl } from '../data/bank';
import { HOOK_EMOJI } from '../logic/emoji';
import { displayName } from '../logic/names';
import { seeded, shuffle } from '../logic/rng';
import { newPerson } from '../logic/schedule';
import type { Identity, Person } from '../model/types';
import { REGION_NAMES, useApp } from '../store/app';
import { factText } from './recall';

/** Meet: face, name, job and where you met, plus an emoji hook. Variants and flags show when a face has them. */
export function Meet({ queue, onBack, onPersonDone, onFinish }: {
  queue: Identity[]; onBack: () => void; onPersonDone: (p: Person) => void; onFinish: (met: Person[]) => void;
}) {
  const app = useApp();
  const [i, setI] = useState(0);
  const [met, setMet] = useState<Person[]>([]);
  const [hook, setHook] = useState<string | undefined>();
  const [note, setNote] = useState('');
  const [focus, setFocus] = useState(0);
  const [flagged, setFlagged] = useState<string[]>([]);
  const [sheet, setSheet] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  const id = queue[i];
  const face = app.bank.face.get(id.faceId);
  const images = face?.images ?? [];
  const facts = id.facts.filter((f) => f.category === 'job' || f.category === 'met');
  const suggestions = useMemo(() => shuffle(HOOK_EMOJI, seeded(id.id)).slice(0, 13), [id.id]);
  const name = displayName(id);

  useEffect(() => { top.current?.scrollIntoView({ block: 'start' }); }, [i]);

  const next = () => {
    const p: Person = { ...newPerson(id, app.day), hookEmoji: hook, hookNote: note.trim() || undefined, flaggedImageIds: flagged };
    onPersonDone(p);
    const all = [...met, p];
    setMet(all);
    if (i + 1 >= queue.length) onFinish(all);
    else { setI(i + 1); setHook(undefined); setNote(''); setFocus(0); setFlagged([]); }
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
        <span class="sc muted" style={{ fontSize: '13px', minWidth: '44px', textAlign: 'right' }}>{REGION_NAMES[id.region].toLowerCase()}</span>
      </div>
      <div class="progress"><div style={{ width: `${((i + 1) / queue.length) * 100}%` }} /></div>

      <div key={id.id} class="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <h1 class="meet-name">{name} {id.lastName}</h1>
          {id.nickname && <span class="center muted" style={{ fontSize: '15px', fontStyle: 'italic', marginTop: '-4px' }}>Goes by {id.nickname}; full first name {id.firstName}</span>}
          <div class="meet-facts">
            {facts.map((f, k) => (
              <>
                {k > 0 && <div class="clue-rule" />}
                <div class="clue"><Diamond filled /><span>{factText(app.bank, f)}</span></div>
              </>
            ))}
          </div>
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

        <div class="hooks">
          <span class="sc muted" style={{ fontSize: '14px' }}>pick a memory hook for {name.toLowerCase()}</span>
          <div class="hook-grid">
            {(hook && !suggestions.some(([e]) => e === hook) ? [[hook, 'chosen'] as [string, string], ...suggestions.slice(0, 12)] : suggestions).map(([e, label]) => (
              <button type="button" aria-label={label} aria-pressed={hook === e} onClick={() => setHook(hook === e ? undefined : e)}>{e}</button>
            ))}
            <button type="button" class="more" onClick={() => setSheet(true)}>More</button>
          </div>
          <input class="note-input" type="text" value={note} onInput={(e) => setNote((e.target as HTMLInputElement).value)} placeholder="Optional note, like “rosy cheeks”" aria-label="Hook note" />
        </div>

        <button type="button" class="btn-ink btn-wide" style={{ marginTop: '6px' }} onClick={next}>
          {i + 1 >= queue.length ? 'Start the round' : 'Next person'}
        </button>
      </div>

      {sheet && <EmojiSheet current={hook} onPick={(e) => { setHook(e); setSheet(false); }} onClose={() => setSheet(false)} />}
    </div>
  );
}

function EmojiSheet({ current, onPick, onClose }: { current?: string; onPick: (e: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const list = HOOK_EMOJI.filter(([, name]) => name.includes(q.trim().toLowerCase()));
  return (
    <div class="sheet-backdrop" onClick={onClose}>
      <div class="sheet" role="dialog" aria-label="All memory hooks" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <input class="note-input" style={{ flex: 1 }} type="search" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} placeholder="Search: rose, owl, violin…" aria-label="Search hooks" />
          <button type="button" class="btn-line" onClick={onClose}>Close</button>
        </div>
        <div class="hook-grid">
          {list.map(([e, name]) => <button type="button" aria-label={name} aria-pressed={current === e} onClick={() => onPick(e)}>{e}</button>)}
        </div>
      </div>
    </div>
  );
}
