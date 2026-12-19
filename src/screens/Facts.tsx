import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Diamond, FaceGlyph } from '../components/icons';
import { imageUrl } from '../data/bank';
import { displayName, matchName, nameSet } from '../logic/names';
import { shuffle } from '../logic/rng';
import { factsPoints, factsWorth } from '../logic/scoring';
import type { Answer, Fact, Person } from '../model/types';
import { useApp } from '../store/app';
import { Diamonds, factText, recordAppearance } from './recall';

export function Facts({ round, onDone }: { round: Person[]; onDone: (a: Answer[]) => void }) {
  const app = useApp();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [value, setValue] = useState('');
  const [shown, setShown] = useState(1);
  const [imgFailed, setImgFailed] = useState<string | null>(null);
  const [fb, setFb] = useState<{ answer: Answer; newFact?: Fact } | null>(null);
  const shownAt = useRef(Date.now());
  const input = useRef<HTMLInputElement>(null);
  const nextBtn = useRef<HTMLButtonElement>(null);
  const timer = useRef<number | undefined>(undefined);

  const knownNames = useMemo(() => nameSet(app.people.map((p) => app.bank.identity.get(p.identityId)!)), [app.people.length]);
  const person = round[i];
  const identity = app.bank.identity.get(person.identityId)!;
  const face = app.bank.face.get(person.faceId);
  // Only facts already revealed to you are used, in a random order for this question.
  const clues = useMemo(() => shuffle(identity.facts.filter((f) => person.revealedFactIds.includes(f.id))), [person.id, i]);
  const totalClues = clues.length + 1; // the face is the last clue
  const faceShown = shown > clues.length;

  useEffect(() => { shownAt.current = Date.now(); if (!fb) input.current?.focus(); }, [i, fb]);
  useEffect(() => { if (fb && !fb.answer.correct) nextBtn.current?.focus(); }, [fb]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const advance = (all: Answer[]) => {
    setFb(null); setValue(''); setShown(1);
    if (i + 1 >= round.length) onDone(all);
    else setI(i + 1);
  };
  const submit = (e: Event) => {
    e.preventDefault();
    if (fb) return;
    const m = matchName(value, identity, knownNames);
    const answer: Answer = { personId: person.id, correct: m.correct, close: m.close, lastNameBonus: m.lastName, ms: Date.now() - shownAt.current, given: value.trim(), cluesUsed: shown, points: 0 };
    answer.points = factsPoints({ ...m, clues: shown });
    const newFact = recordAppearance(app, person);
    const all = [...answers, answer];
    setAnswers(all);
    setFb({ answer, newFact });
    if (answer.correct) timer.current = window.setTimeout(() => advance(all), newFact ? 2400 : 1100);
  };

  const full = `${displayName(identity)} ${identity.lastName}`;
  const hook = app.people.find((p) => p.id === person.id)?.hookEmoji;
  const img = face?.images.find((im) => !person.flaggedImageIds.includes(im.id));

  return (
    <>
      <div class="progress"><div style={{ width: `${(answers.length / round.length) * 100}%` }} /></div>
      <div class="fade-in-late" style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingTop: '6px', flex: 1 }}>
        {!fb ? (
          <div class="question">
            <h2>Who is this? <span class="sc count">{i + 1} of {round.length}</span></h2>
            <span class="hint">Fewer clues, more points.</span>
          </div>
        ) : (
          <div class="feedback" aria-live="polite">
            {fb.answer.correct ? <span class="right">{full}</span> : <span class="wrong">This is {full} {hook ?? ''}</span>}
            {fb.newFact && <span class="newfact">New fact: <b>{factText(app.bank, fb.newFact)}</b></span>}
          </div>
        )}

        <div class="clues">
          <svg width="100%" height="100%" viewBox="0 0 346 300" preserveAspectRatio="none" aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <path d="M6 26V6H26M320 6H340V26M340 274V294H320M26 294H6V274" fill="none" stroke="var(--gold)" stroke-width="1" vector-effect="non-scaling-stroke" />
          </svg>
          {clues.map((f, k) => {
            const visible = k < shown || !!fb;
            return (
              <>
                {k > 0 && <div class="clue-rule" />}
                <div class={`clue${visible ? '' : ' hidden'}`}>
                  <Diamond filled={visible} />
                  <span>{visible ? factText(app.bank, f) : 'Hidden'}</span>
                </div>
              </>
            );
          })}
          <div class="clue-rule" />
          <div class={`clue${faceShown || fb ? '' : ' hidden'}`}>
            {(faceShown || fb) && img && imgFailed !== img.file
              ? <img class="face" src={imageUrl(img.file)} alt="Their face" onError={() => setImgFailed(img.file)} />
              : <FaceGlyph />}
            {!(faceShown || fb) && <span>Hidden, the last clue</span>}
            {(faceShown || fb) && (!img || imgFailed === img.file) && <span>{face ? `A face of about ${face.age} (picture not generated yet)` : 'Face'}</span>}
          </div>
        </div>

        {!fb && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
            <button type="button" class="btn-line" disabled={shown >= totalClues} onClick={() => setShown(shown + 1)}>
              {shown >= totalClues ? 'No more clues' : shown === clues.length ? 'Show the face' : 'Reveal next clue'}
            </button>
            <div class="worth">
              <span class="sc muted" style={{ fontSize: '13px' }}>now worth</span>
              <b>{factsWorth(shown)} <span style={{ fontSize: '16px' }}>points</span></b>
            </div>
          </div>
        )}

        <form class="answer" style={{ marginTop: '8px' }} onSubmit={fb ? (e) => { e.preventDefault(); advance(answers); } : submit}>
          <label for="ans2" class="sc">your answer</label>
          <div class="answer-row">
            <input id="ans2" ref={input} type="text" value={value} disabled={!!fb} onInput={(e) => setValue((e.target as HTMLInputElement).value)}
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
