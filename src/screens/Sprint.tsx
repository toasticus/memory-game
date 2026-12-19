import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Portrait } from '../components/Portrait';
import { displayName, matchName, nameSet } from '../logic/names';
import { sprintPoints } from '../logic/scoring';
import type { Answer, Fact, Person } from '../model/types';
import { useApp } from '../store/app';
import { Diamonds, factText, recordAppearance } from './recall';

interface Feedback { answer: Answer; newFact?: Fact }

export function Sprint({ round, total, onDone }: { round: Person[]; total: number; onDone: (a: Answer[]) => void }) {
  const app = useApp();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [value, setValue] = useState('');
  const [fb, setFb] = useState<Feedback | null>(null);
  const shownAt = useRef(Date.now());
  const input = useRef<HTMLInputElement>(null);
  const nextBtn = useRef<HTMLButtonElement>(null);
  const timer = useRef<number | undefined>(undefined);

  const knownNames = useMemo(() => nameSet(app.people.map((p) => app.bank.identity.get(p.identityId)!)), [app.people.length]);
  const person = round[i];
  const identity = app.bank.identity.get(person.identityId)!;
  const face = app.bank.face.get(person.faceId);
  const image = face?.images.find((im) => !person.flaggedImageIds.includes(im.id));

  useEffect(() => { shownAt.current = Date.now(); if (!fb) input.current?.focus(); }, [i, fb]);
  useEffect(() => { if (fb && !fb.answer.correct) nextBtn.current?.focus(); }, [fb]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const advance = (all: Answer[]) => {
    setFb(null); setValue('');
    if (i + 1 >= round.length) onDone(all);
    else setI(i + 1);
  };

  const submit = (e: Event) => {
    e.preventDefault();
    if (fb) return;
    const ms = Date.now() - shownAt.current;
    const m = matchName(value, identity, knownNames);
    const answer: Answer = { personId: person.id, correct: m.correct, close: m.close, lastNameBonus: m.lastName, ms, given: value.trim(), points: 0 };
    answer.points = sprintPoints({ ...m, ms });
    const newFact = recordAppearance(app, person);
    const all = [...answers, answer];
    setAnswers(all);
    setFb({ answer, newFact });
    if (answer.correct) timer.current = window.setTimeout(() => advance(all), newFact ? 2400 : 900);
  };

  const hook = app.people.find((p) => p.id === person.id)?.hookEmoji;
  const full = `${displayName(identity)} ${identity.lastName}`;

  return (
    <>
      <div class="progress"><div style={{ width: `${(answers.length / total) * 100}%` }} /></div>
      <div class="fade-in-late" style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingTop: '8px', flex: 1 }}>
        <Portrait face={face} image={image} alt="Who is this?" />
        {!fb ? (
          <div class="question">
            <h2>Who is this? <span class="sc count">{i + 1} of {round.length}</span></h2>
            <span class="hint">First name. Last name earns a bonus.</span>
          </div>
        ) : (
          <div class="feedback" aria-live="polite">
            {fb.answer.correct
              ? <span class="right">{full}{fb.answer.close ? ' (close enough)' : ''}</span>
              : <><span class="wrong">This is {full} {hook ?? ''}</span>{fb.answer.given && <span class="muted">You said {fb.answer.given}</span>}</>}
            {fb.newFact && <span class="newfact">New fact: <b>{factText(app.bank, fb.newFact)}</b></span>}
          </div>
        )}
        <form class="answer" onSubmit={fb ? (e) => { e.preventDefault(); advance(answers); } : submit}>
          <label for="ans" class="sc">your answer</label>
          <div class="answer-row">
            <input id="ans" ref={input} type="text" value={value} disabled={!!fb} onInput={(e) => setValue((e.target as HTMLInputElement).value)}
              autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck={false} enterkeyhint="go" placeholder="Type a name" />
            {fb && !fb.answer.correct
              ? <button ref={nextBtn} type="submit" class="btn-ink">Next</button>
              : <button type="submit" class="btn-ink" disabled={!!fb}>Submit</button>}
          </div>
        </form>
        <Diamonds results={answers.map((a) => a.correct)} current={i} total={round.length} />
      </div>
    </>
  );
}
