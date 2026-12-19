import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Diamond, FaceGlyph } from '../components/icons';
import { AnswerLine, Keyboard } from '../components/Keyboard';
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
  const timer = useRef<number | undefined>(undefined);

  const knownNames = useMemo(() => nameSet(app.people.map((p) => app.bank.identity.get(p.identityId)!)), [app.people.length]);
  const person = round[i];
  const identity = app.bank.identity.get(person.identityId)!;
  const face = app.bank.face.get(person.faceId);
  // Only facts already revealed to you are used, in a random order for this question.
  const clues = useMemo(() => shuffle(identity.facts.filter((f) => person.revealedFactIds.includes(f.id))), [person.id, i]);
  const totalClues = clues.length + 1; // the face is the last clue
  const faceShown = shown > clues.length || !!fb;

  useEffect(() => { shownAt.current = Date.now(); }, [i]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const advance = (all: Answer[]) => {
    clearTimeout(timer.current);
    setFb(null); setValue(''); setShown(1);
    if (i + 1 >= round.length) onDone(all);
    else setI(i + 1);
  };
  const answer = (skip: boolean) => {
    if (fb) return;
    const m = skip ? { correct: false, close: false, lastName: false } : matchName(value, identity, knownNames);
    const a: Answer = { personId: person.id, correct: m.correct, close: m.close, lastNameBonus: m.lastName, skipped: skip || undefined, ms: Date.now() - shownAt.current, given: skip ? '' : value.trim(), cluesUsed: shown, points: 0 };
    a.points = factsPoints({ ...m, clues: shown });
    const newFact = recordAppearance(app, person);
    const all = [...answers, a];
    setAnswers(all);
    setFb({ answer: a, newFact });
    if (a.correct) timer.current = window.setTimeout(() => advance(all), newFact ? 2400 : 1100);
  };

  const full = `${displayName(identity)} ${identity.lastName}`;
  const hook = app.people.find((p) => p.id === person.id)?.hookEmoji;
  const img = face?.images.find((im) => !person.flaggedImageIds.includes(im.id));

  return (
    <div class="recall-body fade-in-late">
      <Diamonds results={answers.map((a) => a.correct)} current={i} total={round.length} top />
      <div class="slot-row">
        {!fb ? (
          <div class="question compact">
            <h2>Who is this? <span class="sc count">{i + 1} of {round.length}</span></h2>
            <span class="hint">Fewer clues, more points.</span>
          </div>
        ) : (
          <div class="feedback compact" aria-live="polite">
            {fb.answer.correct ? <span class="right">{full}</span> : <span class="wrong">This is {full} {hook ?? ''}</span>}
            {fb.newFact && <span class="newfact">New fact: <b>{factText(app.bank, fb.newFact)}</b></span>}
          </div>
        )}
      </div>

      <div class="clues scroll">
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
        <div class={`clue${faceShown ? '' : ' hidden'}`}>
          {faceShown && img && imgFailed !== img.file
            ? <img class="face" src={imageUrl(img.file)} alt="Their face" onError={() => setImgFailed(img.file)} />
            : <FaceGlyph />}
          {!faceShown && <span>Hidden, the last clue</span>}
          {faceShown && (!img || imgFailed === img.file) && <span>A face of about {face?.age ?? '?'} (picture missing)</span>}
        </div>
      </div>

      <div class="facts-tools">
        <button type="button" class="btn-line" disabled={!!fb || shown >= totalClues} onClick={() => setShown(shown + 1)}>
          {shown >= totalClues ? 'No more clues' : shown === clues.length ? 'Show the face' : 'Reveal next clue'}
        </button>
        <div class="worth">
          <span class="sc muted" style={{ fontSize: '13px' }}>{fb ? 'earned' : 'now worth'}</span>
          <b>{fb ? fb.answer.points : factsWorth(shown)} <span style={{ fontSize: '15px' }}>points</span></b>
        </div>
      </div>

      <AnswerLine value={fb ? fb.answer.given : value} active={!fb} />
      <Keyboard value={value} onChange={setValue} mode={!fb ? 'answer' : fb.answer.correct ? 'wait' : 'next'}
        onSubmit={() => (fb ? (!fb.answer.correct && advance(answers)) : answer(false))} onSkip={() => answer(true)} />
    </div>
  );
}
