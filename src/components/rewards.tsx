import { useEffect, useRef, useState } from 'preact/hooks';
import { PATTERNS, SCHEMES, newUnlocks, patternSample, shownScheme, type Reward, type Scheme } from '../logic/themes';
import { useApp } from '../store/app';
import { Ornament } from './icons';

const PREVIEW_S = 20;
const kindName = (r: Reward) => (r.kind === 'scheme' ? 'color scheme' : 'background pattern');

/** Counts a preview down at the bottom of the screen and ends it. */
export function PreviewBar({ reward, onEnd }: { reward: Reward; onEnd: () => void }) {
  const [endsAt] = useState(() => Date.now() + PREVIEW_S * 1000);
  const [left, setLeft] = useState(PREVIEW_S);
  useEffect(() => {
    const t = setInterval(() => {
      const s = Math.ceil((endsAt - Date.now()) / 1000);
      if (s > 0) setLeft(s);
      else onEnd();
    }, 250);
    return () => clearInterval(t);
  }, []);
  return (
    <div class="preview-bar" role="region" aria-label="Preview">
      <span class="what"><span class="sc">previewing</span><b>{reward.name}</b></span>
      <span class="left" role="timer" aria-label={`${left} seconds left`}>{left}s</span>
      <button type="button" onClick={onEnd}>End</button>
    </div>
  );
}

function Sample({ reward, scheme }: { reward: Reward; scheme: Scheme }) {
  if (reward.kind === 'scheme') {
    return <div class="sample">{SCHEMES.find((s) => s.id === reward.id)!.swatch.map((c) => <span key={c} style={{ background: c }} />)}</div>;
  }
  const p = PATTERNS.find((x) => x.id === reward.id)!;
  return <div class="sample" style={{ backgroundImage: patternSample(p, scheme), backgroundSize: p.size }} />;
}

/** Announces rewards that just unlocked, one at a time. Each is announced once. */
export function UnlockNotice({ delayMs = 0 }: { delayMs?: number }) {
  const { lifetime, settings, setSettings, preview, setPreview } = useApp();
  const [ready, setReady] = useState(delayMs === 0);
  const main = useRef<HTMLButtonElement>(null);
  const reward = newUnlocks(lifetime, settings.announcedRewards ?? [])[0];

  useEffect(() => {
    if (ready) return;
    const t = setTimeout(() => setReady(true), delayMs);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => { if (ready && reward) main.current?.focus({ preventScroll: true }); }, [ready, reward?.id]);

  if (!ready || !reward) return null;
  const close = (use: boolean) => {
    if (use) setPreview(null);
    setSettings({
      announcedRewards: [...(settings.announcedRewards ?? []), reward.id],
      ...(use ? { [reward.kind]: reward.id } : {}),
    });
  };
  return (
    <div class="sheet-backdrop unlock-backdrop" onKeyDown={(e) => { if (e.key === 'Escape') close(false); }}>
      <div class="deco unlock" role="dialog" aria-modal="true" aria-labelledby="unlock-title">
        <h2 id="unlock-title">Unlocked!</h2>
        <Ornament />
        <Sample reward={reward} scheme={shownScheme(settings, preview)} />
        <span class="unlock-name">{reward.name}</span>
        <p class="muted">A new {kindName(reward)} for reaching {reward.unlockAt.toLocaleString('en-US')} lifetime points.</p>
        <button type="button" class="btn-ink btn-wide" ref={main} onClick={() => close(true)}>Use it now</button>
        <button type="button" class="btn-line" onClick={() => close(false)}>Not now</button>
      </div>
    </div>
  );
}
