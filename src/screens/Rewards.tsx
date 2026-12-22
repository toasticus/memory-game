import type { ComponentChildren } from 'preact';
import { Lock, Ornament } from '../components/icons';
import { PATTERNS, REWARDS, SCHEMES, patternSample, shownScheme } from '../logic/themes';
import { REWARDS_VERSION, useApp } from '../store/app';
import type { Page } from './Menu';
import { Nav } from './Nav';

export function Rewards({ onNav }: { onNav: (p: Page) => void }) {
  const { lifetime, settings, setSettings, preview, setPreview } = useApp();
  const shown = shownScheme(settings, preview);
  /** A locked reward is tried on for a few seconds; an unlocked one is used from now on. */
  const pick = (id: string, unlockAt: number, use: () => void) => {
    if (lifetime < unlockAt) { setPreview(REWARDS.find((r) => r.id === id) ?? null); return; }
    setPreview(null);
    use();
  };
  const row = (id: string, name: string, unlockAt: number, inUse: boolean, use: () => void, thumb: ComponentChildren) => {
    const locked = lifetime < unlockAt, trying = preview?.id === id;
    const points = `${unlockAt.toLocaleString('en-US')} points`;
    return (
      <button key={id} type="button" role="radio" aria-checked={inUse} class={`reward-row${locked ? ' locked' : ''}${trying ? ' trying' : ''}`} onClick={() => pick(id, unlockAt, use)}>
        {thumb}
        <span class="reward-text">
          <span class="reward-name">{name}</span>
          <span class="reward-points">{trying ? 'Previewing now' : unlockAt === 0 ? 'Yours from the start' : locked ? `Unlocks at ${points}` : `Unlocked at ${points}`}</span>
        </span>
        <span class={`reward-box${inUse ? ' on' : ''}`} aria-hidden="true">
          {inUse ? <svg width="16" height="14" viewBox="0 0 16 14"><path d="M2 7.5C4 9 5.2 10.5 6.2 12C8.5 7 11 4 14.5 1.8" fill="none" stroke="var(--on-ink)" stroke-width="2" stroke-linecap="round" /></svg>
            : locked ? <Lock /> : null}
        </span>
      </button>
    );
  };

  return (
    <div class="screen rewards">
      <div class="page-head">
        <p class="sc">lifetime points · {lifetime.toLocaleString('en-US')}</p>
        <h1>Rewards <span class="card-ver">{REWARDS_VERSION}</span></h1>
        <Ornament />
      </div>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <h2 class="sc">color schemes</h2>
        <div class="reward-rows" role="radiogroup" aria-label="Color schemes">
          {SCHEMES.map((s) => row(s.id, s.name, s.unlockAt, settings.scheme === s.id, () => setSettings({ scheme: s.id }),
            <span class="swatch">{s.swatch.map((c) => <span key={c} style={{ background: c }} />)}</span>))}
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <h2 class="sc">background patterns</h2>
        <div class="reward-rows" role="radiogroup" aria-label="Background patterns">
          {PATTERNS.map((p) => row(p.id, p.name, p.unlockAt, settings.pattern === p.id, () => setSettings({ pattern: p.id }),
            <span class="pattern" style={{ backgroundImage: patternSample(p, shown), backgroundSize: p.sampleSize ?? p.size }} />))}
        </div>
      </section>

      <p class="center muted" style={{ margin: 0, fontSize: '14px', fontStyle: 'italic' }}>Tap a locked reward to preview it.</p>
      <Nav current="rewards" onNav={onNav} />
    </div>
  );
}
