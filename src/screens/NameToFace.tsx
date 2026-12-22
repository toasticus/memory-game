import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { imageUrl } from '../data/bank';
import { FACE_LEVELS, pickChoices, pickPoints, type Choice } from '../logic/faces';
import { displayName } from '../logic/names';
import type { Answer, Person } from '../model/types';
import { useApp } from '../store/app';
import { Diamonds, Hints, MissView, recordAppearance, useHints } from './recall';

/** Start the countdown after this long even if a picture is still loading. */
const LOAD_LIMIT_MS = 3000;
const TICK_MS = 100;

/** Name to Face: pick the right one of six portraits before time runs out. With `recap`, a second try for no points. */
export function NameToFace({ round, level, onDone, recap = false }: {
  round: Person[]; level: number; onDone: (a: Answer[]) => void; recap?: boolean;
}) {
  const app = useApp();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [fb, setFb] = useState<{ answer: Answer; picked?: Choice } | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const settled = useRef(new Set<string>());
  const next = useRef<number | undefined>(undefined);

  const person = round[i];
  const identity = app.bank.identity.get(person.identityId)!;
  const choices = useMemo(() => pickChoices(app.bank, app.people, person, level), [i]);
  const hints = useHints(person, level, i);
  const limitMs = FACE_LEVELS[level].pickS * 1000;
  const leftMs = startedAt === null ? limitMs : Math.max(0, limitMs - (now - startedAt));

  const begin = () => {
    const t = Date.now();
    setNow(t);
    setStartedAt((s) => s ?? t);
  };
  useEffect(() => {
    const t = window.setTimeout(begin, LOAD_LIMIT_MS);
    return () => clearTimeout(t);
  }, [i]);
  useEffect(() => () => clearTimeout(next.current), []);

  const pictureSettled = (faceId: string) => {
    settled.current.add(faceId);
    if (choices.every((c) => settled.current.has(c.faceId))) begin();
  };

  const advance = (all: Answer[]) => {
    clearTimeout(next.current);
    if (i + 1 >= round.length) { onDone(all); return; }
    settled.current.clear();
    setFb(null); setStartedAt(null); setI(i + 1);
  };

  const answer = (picked?: Choice) => {
    if (fb || startedAt === null) return;
    const ms = Math.min(limitMs, Date.now() - startedAt);
    const correct = picked?.identityId === person.identityId;
    const a: Answer = {
      personId: person.id, correct, close: false, lastNameBonus: false, ms,
      given: picked ? displayName(app.bank.identity.get(picked.identityId)!) : '', usedClue: hints.clueShown || undefined,
      points: recap ? 0 : pickPoints(level, { correct, ms, usedClue: hints.clueShown }),
    };
    if (!recap) recordAppearance(app, person);
    const all = [...answers, a];
    setAnswers(all);
    setFb({ answer: a, picked });
    if (correct) next.current = window.setTimeout(() => advance(all), 1000);
  };

  // The countdown; running out counts as a miss.
  const latest = useRef(answer);
  latest.current = answer;
  useEffect(() => {
    if (startedAt === null || fb) return;
    const t = setInterval(() => {
      setNow(Date.now());
      if (Date.now() - startedAt >= limitMs) latest.current();
    }, TICK_MS);
    return () => clearInterval(t);
  }, [startedAt, fb]);

  if (fb && !fb.answer.correct) {
    const met = fb.picked && app.people.some((p) => p.identityId === fb.picked!.identityId);
    return (
      <div class="recall-body">
        <Diamonds results={answers.map((a) => a.correct)} current={i} total={round.length} top />
        <MissView person={person} onNext={() => advance(answers)}
          note={!fb.picked ? 'Time ran out' : met ? `You picked ${fb.answer.given}` : "You picked someone you haven't met"} />
      </div>
    );
  }

  const seconds = Math.ceil(leftMs / 1000);
  return (
    <div class="recall-body fade-in-late">
      <Diamonds results={answers.map((a) => a.correct)} current={i} total={round.length} top />
      <div class="question compact">
        <span class="sc muted nf-ask">{recap ? 'second try: find' : 'find'} <span class="count">· {i + 1} of {round.length}</span></span>
        <h2 class={fb ? 'nf-name right' : 'nf-name'} aria-live="polite">{displayName(identity)}{fb ? ` ${identity.lastName}` : ''}</h2>
      </div>
      <div class="nf-time">
        <div class="meter fc-timer" role="timer" aria-label={`${seconds} seconds left`}>
          <div class="fc-countdown" style={{ width: `${(leftMs / limitMs) * 100}%` }} />
        </div>
        <span>{seconds} s</span>
      </div>
      <Hints hints={hints} disabled={!!fb} />
      <div key={i} class="nf-grid" role="group" aria-label="Portraits">
        {choices.map((c, k) => {
          const flagged = app.people.find((p) => p.identityId === c.identityId)?.flaggedImageIds ?? [];
          const img = app.bank.face.get(c.faceId)?.images.find((im) => !flagged.includes(im.id));
          const right = !!fb && c.identityId === person.identityId;
          return (
            <button key={c.faceId} type="button" class={fb ? (right ? 'right' : 'dim') : ''} aria-label={`Portrait ${k + 1}`}
              disabled={!!fb || startedAt === null} onClick={() => answer(c)}>
              {img && <img src={imageUrl(img.file)} alt="" draggable={false}
                onLoad={() => pictureSettled(c.faceId)} onError={() => pictureSettled(c.faceId)} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
