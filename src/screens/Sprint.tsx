import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Portrait } from '../components/Portrait';
import { AnswerLine, Keyboard } from '../components/Keyboard';
import { displayName, matchName, nameSet } from '../logic/names';
import { sprintPoints } from '../logic/scoring';
import type { Answer, Fact, Person } from '../model/types';
import { useApp } from '../store/app';
import { Diamonds, factText, recordAppearance } from './recall';

interface Feedback { answer: Answer; newFact?: Fact }

/** Face to name. With `recap`, it's the end-of-round second try on missed people: no points, no fact reveals. */
export function Sprint({ round, onDone, recap = false }: { round: Person[]; onDone: (a: Answer[]) => void; recap?: boolean }) {
  const app = useApp();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [value, setValue] = useState('');
  const [fb, setFb] = useState<Feedback | null>(null);
  const shownAt = useRef(Date.now());
  const timer = useRef<number | undefined>(undefined);

  const knownNames = useMemo(() => nameSet(app.people.map((p) => app.bank.identity.get(p.identityId)!)), [app.people.length]);
  const person = round[i];
  const identity = app.bank.identity.get(person.identityId)!;
  const face = app.bank.face.get(person.faceId);
  const image = face?.images.find((im) => !person.flaggedImageIds.includes(im.id));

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
    const a: Answer = { personId: person.id, correct: m.correct, close: m.close, lastNameBonus: m.lastName, skipped: skip || undefined, ms, given: skip ? '' : value.trim(), points: 0 };
    a.points = recap ? 0 : sprintPoints({ ...m, ms });
    const newFact = recap ? undefined : recordAppearance(app, person);
    const all = [...answers, a];
    setAnswers(all);
    setFb({ answer: a, newFact });
    if (a.correct) timer.current = window.setTimeout(() => advance(all), newFact ? 2400 : 900);
  };

  const hook = app.people.find((p) => p.id === person.id)?.hookEmoji;
  const full = `${displayName(identity)} ${identity.lastName}`;

  return (
    <div class="recall-body fade-in-late">
      <Diamonds results={answers.map((a) => a.correct)} current={i} total={round.length} top />
      <div class="portrait-fit"><Portrait face={face} image={image} alt="Who is this?" /></div>
      <div class="slot-row">
        {!fb ? (
          <div class="question compact">
            <h2>{recap ? 'Second try' : 'Who is this?'} <span class="sc count">{i + 1} of {round.length}</span></h2>
          </div>
        ) : (
          <div class="feedback compact" aria-live="polite">
            {fb.answer.correct
              ? <span class="right">{full}{fb.answer.close ? ' (close enough)' : ''}{recap ? ', got it this time' : ''}</span>
              : <><span class="wrong">This is {full} {hook ?? ''}</span>{fb.answer.given && <span class="muted">You said {fb.answer.given}</span>}</>}
            {fb.newFact && <span class="newfact">New fact: <b>{factText(app.bank, fb.newFact)}</b></span>}
          </div>
        )}
      </div>
      <AnswerLine value={fb ? fb.answer.given : value} active={!fb} />
      <Keyboard value={value} onChange={setValue} mode={!fb ? 'answer' : fb.answer.correct ? 'wait' : 'next'}
        onSubmit={() => (fb ? (!fb.answer.correct && advance(answers)) : answer(false))} onSkip={() => answer(true)} />
    </div>
  );
}
