import { useState } from 'preact/hooks';
import { checkClue } from '../logic/clue';
import { displayName } from '../logic/names';
import type { Identity } from '../model/types';

/**
 * The box for a person's clue, with its save button. A clue that is little more than the name
 * asks for a second thought first. `onSave` gets undefined when the box is empty.
 * Without a `saveLabel`, a Save button appears once the clue is changed; with one, it's always there.
 */
export function ClueInput({ identity, value, onSave, saveLabel }: {
  identity: Identity; value?: string; onSave: (clue: string | undefined) => void; saveLabel?: string;
}) {
  const [text, setText] = useState(value ?? '');
  const [asking, setAsking] = useState(false);
  const clue = text.trim() || undefined;
  const commit = () => {
    setAsking(false);
    (document.activeElement as HTMLElement | null)?.blur();
    onSave(clue);
  };
  const save = () => {
    if (clue && clue !== value && checkClue(clue, identity).tooClose) setAsking(true);
    else commit();
  };
  return (
    <form class="clue-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <label>
        <span class="sc muted">your clue for {displayName(identity)}</span>
        <input class="note-input" type="text" value={text} maxLength={60} autocomplete="off" enterkeyhint="done"
          onInput={(e) => setText(e.currentTarget.value)} placeholder="Like “duck” for Donald" />
      </label>
      {(saveLabel || clue !== value) && <button type="submit" class={saveLabel ? 'btn-ink btn-wide' : 'btn-line'}>{saveLabel ?? 'Save clue'}</button>}
      {asking && (
        <div class="sheet-backdrop unlock-backdrop">
          <div class="deco unlock" role="alertdialog" aria-modal="true" aria-labelledby="clue-ask">
            <p id="clue-ask">That seems close to the name itself... This game works best when you link the name to something else you can picture.</p>
            <button type="button" class="btn-ink" autofocus onClick={() => setAsking(false)}>Rewrite my clue</button>
            <button type="button" class="btn-line" onClick={commit}>Use it anyway</button>
          </div>
        </div>
      )}
    </form>
  );
}
