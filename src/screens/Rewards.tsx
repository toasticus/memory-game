import { Check, Lock, Ornament } from '../components/icons';
import { PATTERNS, SCHEMES } from '../logic/themes';
import { useApp } from '../store/app';
import type { Page } from './Menu';
import { Nav } from './Nav';

export function Rewards({ onNav }: { onNav: (p: Page) => void }) {
  const { lifetime, settings, setSettings } = useApp();
  const state = (inUse: boolean, unlockAt: number) =>
    inUse ? <span class="reward-state on"><Check size={16} label="" /><span class="sc">in use</span></span>
      : lifetime >= unlockAt ? <span class="reward-state sc">tap to use</span>
        : <span class="reward-state" style={{ fontSize: '13px' }}><Lock />at {unlockAt.toLocaleString('en-US')} points</span>;

  return (
    <div class="screen rewards">
      <div class="page-head">
        <p class="sc">lifetime points · {lifetime.toLocaleString('en-US')}</p>
        <h1>Rewards</h1>
        <Ornament />
      </div>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <h2 class="sc">color schemes</h2>
        <div class="reward-grid">
          {SCHEMES.map((s) => {
            const locked = lifetime < s.unlockAt, inUse = settings.scheme === s.id;
            return (
              <button type="button" class={`reward${locked ? ' locked' : ''}`} aria-pressed={inUse} aria-disabled={locked}
                onClick={() => !locked && setSettings({ scheme: s.id })}>
                <span class="swatch">{s.swatch.map((c) => <span style={{ background: c }} />)}</span>
                <span class="reward-name">{s.name}</span>
                {state(inUse, s.unlockAt)}
              </button>
            );
          })}
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <h2 class="sc">background patterns</h2>
        <div class="reward-grid">
          {PATTERNS.map((p) => {
            const locked = lifetime < p.unlockAt, inUse = settings.pattern === p.id;
            return (
              <button type="button" class={`reward${locked ? ' locked' : ''}`} aria-pressed={inUse} aria-disabled={locked}
                onClick={() => !locked && setSettings({ pattern: p.id })}>
                <span class="pattern" style={{ backgroundImage: p.css(3.2), backgroundSize: p.size === undefined ? undefined : '32px 32px' }} />
                <span class="reward-name">{p.name}</span>
                {state(inUse, p.unlockAt)}
              </button>
            );
          })}
        </div>
      </section>

      <p class="center muted" style={{ margin: 0, fontSize: '14px', fontStyle: 'italic' }}>New rewards unlock as your lifetime points grow.</p>
      <Nav current="rewards" onNav={onNav} />
    </div>
  );
}
