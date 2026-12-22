import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Portrait } from '../components/Portrait';
import { AnswerLine, Keyboard } from '../components/Keyboard';
import { namePoints } from '../logic/faces';
import { displayName, matchName, nameSet } from '../logic/names';
import type { Answer, Person } from '../model/types';
import { useApp } from '../store/app';
import { Diamonds, Hints, MissView, recordAppearance, useHints } from './recall';

/** Face to Name. With `recap`, it's the end-of-round second try on missed people: no points. */
export function FaceToName({ round, level, onDone, recap = false }: {
  round: Person[]; level: number; onDone: (a: Answer[]) => void; recap?: boolean;
}) {
  const app = useApp();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [value, setValue] = useState('');
  const [fb, setFb] = useState<Answer | null>(null);
  const shownAt = useRef(Date.now());
  const timer = useRef<number | undefined>(undefined);

  const knownNames = useMemo(() => nameSet(app.people.map((p) => app.bank.identity.get(p.identityId)!)), [app.people.length]);
  const person = round[i];
  const identity = app.bank.identity.get(person.identityId)!;
  const face = app.bank.face.get(person.faceId);
  const image = face?.images.find((im) => !person.flaggedImageIds.includes(im.id));
  const hints = useHints(person, level, i);

  useEffect(() => { shownAt.current = Date.now(); }, [i]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const advance = (all: Answer[]) => {
    clearTimeout(timer.current);
    setFb(null); setValue('');
    if (i + 1 >= round.length) onDone(all);
    else setI(i + 1);
  };

  const answer = (skip: boolean) => {
    if (fb) return;
    const ms = Date.now() - shownAt.current;
    const m = skip ? { correct: false, close: false, lastName: false } : matchName(value, identity, knownNames);
    const a: Answer = {
      personId: person.id, correct: m.correct, close: m.close, lastNameBonus: m.lastName, skipped: skip || undefined, ms,
      given: skip ? '' : value.trim(), usedClue: hints.clueShown || undefined, points: 0,
    };
    a.points = recap ? 0 : namePoints(level, { ...m, ms, usedClue: hints.clueShown });
    if (!recap) recordAppearance(app, person);
    const all = [...answers, a];
    setAnswers(all);
    setFb(a);
    if (a.correct) timer.current = window.setTimeout(() => advance(all), 900);
  };

  return (
    <div class="recall-body fade-in-late">
      <Diamonds results={answers.map((a) => a.correct)} current={i} total={round.length} top />
      {fb && !fb.correct ? (
        <MissView person={person} note={fb.given ? `You said ${fb.given}` : undefined} onNext={() => advance(answers)} />
      ) : (
        <>
          <div class="face-and-hints">
            <div class="portrait-fit"><Portrait face={face} image={image} alt="Who is this?" /></div>
            <Hints hints={hints} disabled={!!fb} />
          </div>
          <div class="slot-row">
            {!fb ? (
              <div class="question compact">
                <h2>{recap ? 'Second try' : 'Who is this?'} <span class="sc count">{i + 1} of {round.length}</span></h2>
              </div>
            ) : (
              <div class="feedback compact" aria-live="polite">
                <span class="right">{displayName(identity)} {identity.lastName}{fb.close ? ' (close enough)' : ''}{recap ? ', got it this time' : ''}</span>
              </div>
            )}
          </div>
          <AnswerLine value={fb ? fb.given : value} active={!fb} />
          <Keyboard value={value} onChange={setValue} mode={fb ? 'wait' : 'answer'} onSubmit={() => answer(false)} onSkip={() => answer(true)} />
        </>
      )}
    </div>
  );
}
