import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { loadBank, type Bank } from './data/bank';
import { loadAll, saveRound, saveSettings, savePeople } from './store/db';
import { ACTIVITIES, AppCtx, PEOPLE_ON, type AppApi } from './store/app';
import { writeOutEmojiHooks } from './logic/clue';
import { dayKey } from './logic/day';
import { lifetimePoints, resumePeople, retireDue, summarizeDays } from './logic/schedule';
import { BEFORE_NOTICES, applyTheme, unlockedRewards, type Reward } from './logic/themes';
import type { ActivityId, Person, RoundResult, Settings } from './model/types';
import { Menu, type Page } from './screens/Menu';
import { ActivityScreen } from './screens/Activity';
import { Rewards } from './screens/Rewards';
import { PreviewBar, UnlockNotice } from './components/rewards';
import { Stats } from './screens/Stats';
import { People } from './screens/People';

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Where the activity header card sits: the screen's top padding. */
const HEADER_TOP = 22;

type View = { k: 'page'; page: Page; statsFor?: ActivityId } | { k: 'activity'; id: ActivityId };

export function App() {
  const [bank, setBank] = useState<Bank | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [rounds, setRounds] = useState<RoundResult[]>([]);
  const [settings, setSettingsState] = useState<Settings | null>(null);
  const [day, setDay] = useState(dayKey());

  const [view, setView] = useState<View>({ k: 'page', page: 'menu' });
  const [opening, setOpening] = useState<{ id: ActivityId; dy: number } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [preview, setPreview] = useState<Reward | null>(null);
  const [enterKey, setEnterKey] = useState(0);
  /** The page showing was reached by leaving a game, so it comes in at the games' quicker pace. */
  const [fromGame, setFromGame] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    Promise.all([loadBank(), loadAll()]).then(([b, data]) => {
      let s = data.settings;
      const changed = new Set(writeOutEmojiHooks(data.people));
      if (PEOPLE_ON) {
        if (s.peoplePausedSince) {
          resumePeople(data.people, s.peoplePausedSince, dayKey()).forEach((p) => changed.add(p));
          s = { ...s, peoplePausedSince: undefined };
          saveSettings(s);
        }
        retireDue(data.people, dayKey()).forEach((p) => changed.add(p));
      } else if (!s.peoplePausedSince) {
        s = { ...s, peoplePausedSince: dayKey() };
        saveSettings(s);
      }
      if (changed.size) savePeople([...changed]);
      setBank(b); setPeople(data.people); setRounds(data.rounds);
      if (!s.announcedRewards) {
        // First start with unlock notices: older rewards already earned don't need one, newly added ones do.
        s = { ...s, announcedRewards: unlockedRewards(lifetimePoints(summarizeDays(data.rounds))).map((r) => r.id).filter((id) => BEFORE_NOTICES.includes(id)) };
        saveSettings(s);
      }
      setSettingsState(s);
    }).catch((e) => setError(String(e?.message ?? e)));
    // Keep the day current if the app stays open past 4 AM.
    const t = setInterval(() => setDay(dayKey()), 60_000);
    return () => { clearInterval(t); timers.current.forEach(clearTimeout); };
  }, []);

  useLayoutEffect(() => {
    if (!settings) return;
    applyTheme(preview?.kind === 'scheme' ? preview.id : settings.scheme, preview?.kind === 'pattern' ? preview.id : settings.pattern);
  }, [settings?.scheme, settings?.pattern, preview]);

  const days = useMemo(() => summarizeDays(rounds), [rounds]);
  if (error) return <div class="app"><div class="screen"><p>Something went wrong loading the app: {error}</p></div></div>;
  if (!bank || !settings) return <div class="app" />;

  const api: AppApi = {
    bank, people, rounds, settings, day, days, lifetime: lifetimePoints(days),
    upsertPeople(ps) {
      setPeople((cur) => {
        const m = new Map(cur.map((p) => [p.id, p]));
        for (const p of ps) m.set(p.id, p);
        return [...m.values()];
      });
      savePeople(ps);
    },
    addRound(round) {
      const r = { ...round, version: ACTIVITIES.find((a) => a.id === round.activity)?.version };
      setRounds((cur) => [...cur, r]);
      saveRound(r);
    },
    setSettings(s) {
      const next = { ...settings, ...s };
      setSettingsState(next);
      saveSettings(next);
    },
    preview, setPreview,
    openDailyStats(id) { leaveTo({ k: 'page', page: 'stats', statsFor: id }); },
  };

  const later = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, reduceMotion() ? 0 : ms)); };

  const open = (id: ActivityId, cardTop: number) => {
    if (opening) return;
    setPreview(null);
    setOpening({ id, dy: HEADER_TOP - cardTop });
    later(300, () => { window.scrollTo(0, 0); setView({ k: 'activity', id }); setOpening(null); });
  };
  const leaveTo = (next: View) => {
    if (leaving) return;
    setLeaving(true);
    later(175, () => { window.scrollTo(0, 0); setView(next); setLeaving(false); setFromGame(true); setEnterKey((k) => k + 1); });
  };
  const exit = () => leaveTo({ k: 'page', page: 'menu' });
  const goPage = (page: Page) => { window.scrollTo(0, 0); setView({ k: 'page', page }); setFromGame(false); setEnterKey((k) => k + 1); };

  const pageFade = fromGame ? 'fade-in quick' : 'fade-in';

  return (
    <AppCtx.Provider value={api}>
      <div class={`app${preview ? ' previewing' : ''}`}>
        {view.k === 'activity'
          ? <div class={leaving ? 'fading-out' : ''}><ActivityScreen id={view.id} onExit={exit} /></div>
          : view.page === 'menu'
            ? <div key={`m${enterKey}`} class={enterKey ? pageFade : ''}><Menu opening={opening} onOpen={open} onNav={goPage} /></div>
            : view.page === 'rewards'
              ? <div key={`r${enterKey}`} class="fade-in"><Rewards onNav={goPage} /></div>
              : view.page === 'stats'
                ? <div key={`s${enterKey}`} class={pageFade}><Stats activity={view.statsFor} onNav={goPage} /></div>
                : <div key={`p${enterKey}`} class="fade-in"><People onNav={goPage} /></div>}
        {view.k === 'page' && !opening && <UnlockNotice />}
        {preview && <PreviewBar key={preview.id} reward={preview} onEnd={() => setPreview(null)} />}
      </div>
    </AppCtx.Provider>
  );
}
