import { useEffect, useRef } from 'preact/hooks';

/**
 * On-screen keyboard (Wordle-style), so the phone's own keyboard never opens and
 * the portrait stays put. A physical keyboard works too.
 */
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export function Keyboard({ value, onChange, onSubmit, onSkip, mode }: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  onSkip: () => void;
  /** answer: typing; next: showing the right answer after a miss; wait: brief pause after a correct answer */
  mode: 'answer' | 'next' | 'wait';
}) {
  const typing = mode === 'answer';
  const latest = useRef({ value, onChange, onSubmit, onSkip, mode });
  latest.current = { value, onChange, onSubmit, onSkip, mode };

  const press = (k: string) => {
    const { value: v, onChange: set, mode: m } = latest.current;
    if (m !== 'answer') return;
    if (k === 'back') set(v.slice(0, -1));
    else if (k === ' ' || k === '-') { if (v && !/[ -]$/.test(v) && v.length < 40) set(v + k); }
    else if (v.length < 40) set(v + (v === '' || /[ -]$/.test(v) ? k.toUpperCase() : k));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      const { mode: m, onSubmit: submit, onSkip: skip } = latest.current;
      if (e.key === 'Enter') { e.preventDefault(); if (m !== 'wait') submit(); return; }
      if (e.key === 'Escape') { if (m === 'answer') skip(); return; }
      if (e.key === 'Backspace') { e.preventDefault(); press('back'); return; }
      if (e.key === ' ' || e.key === '-') { e.preventDefault(); press(e.key); return; }
      if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div class="kbd" role="group" aria-label="Keyboard">
      {ROWS.map((row, r) => (
        <div class="kbd-row">
          {r === 1 && <span class="kbd-half" />}
          {[...row].map((k) => <button type="button" class="key" disabled={!typing} onClick={() => press(k)}>{k}</button>)}
          {r === 1 && <span class="kbd-half" />}
          {r === 2 && (
            <button type="button" class="key wide" aria-label="Delete" disabled={!typing || !value} onClick={() => press('back')}>
              <svg width="24" height="16" viewBox="0 0 24 16" aria-hidden="true"><path d="M7 1H22V15H7L1 8Z" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M11 5L17 11M17 5L11 11" stroke="currentColor" stroke-width="1.3" /></svg>
            </button>
          )}
        </div>
      ))}
      <div class="kbd-row">
        <button type="button" class="key action skip" disabled={!typing} onClick={() => latest.current.onSkip()}>Skip</button>
        <button type="button" class="key space" aria-label="Space" disabled={!typing} onClick={() => press(' ')}>space</button>
        <button type="button" class="key action submit" disabled={mode === 'wait'} onClick={() => latest.current.onSubmit()}>
          {mode === 'next' ? 'Next' : 'Submit'}
        </button>
      </div>
    </div>
  );
}

/** The typed answer, shown as a line of text with a caret. Not a real input, so no system keyboard. */
export function AnswerLine({ value, placeholder = 'Type a name', active }: { value: string; placeholder?: string; active: boolean }) {
  return (
    <div class="answer-line" role="textbox" aria-label="Your answer" aria-readonly="true">
      {value ? <span>{value}</span> : <span class="ph">{placeholder}</span>}
      {active && <span class="caret" aria-hidden="true" />}
    </div>
  );
}
