import { lazy, Suspense, useEffect, useMemo, useReducer, useState } from 'react';
import type { ScenarioInput } from './engine/scenario';
import { fmtDate, todayMidnight } from './lib/format';
import { Forecast } from './screens/Forecast';
import { decodeScenario, parseHash, type Route } from './state/share';
import { daysSince, loadLocal, parseIsoDate, rebaseActions, reducer, saveLocal } from './state/store';
import { ThemeSelect } from './ui/ThemeSelect';
import { useSimulation } from './worker/useSimulation';

// Secondary screens load on first visit, keeping the first paint of the Forecast light.
const Calibrate = lazy(() => import('./screens/Calibrate').then((m) => ({ default: m.Calibrate })));
const Method = lazy(() => import('./screens/Method').then((m) => ({ default: m.Method })));
const About = lazy(() => import('./screens/About').then((m) => ({ default: m.About })));

const TABS: [Route, string][] = [
  ['forecast', 'Forecast'],
  ['calibrate', 'Calibrate'],
  ['method', 'Method'],
  ['about', 'About'],
];

export function App() {
  const [today] = useState(() => todayMidnight());
  const [state, dispatch] = useReducer(reducer, today, loadLocal);
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash).route);
  const [notice, setNotice] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const [dayChanged, setDayChanged] = useState(false);

  // Hash routing, plus loading a shared scenario from #/forecast?s=...
  useEffect(() => {
    let alive = true;
    const onHash = () => {
      const { route: r, share } = parseHash(window.location.hash);
      setRoute(r);
      if (share) {
        void decodeScenario(share).then((res) => {
          if (!alive) return;
          if (res.ok) {
            const shift = daysSince(res.data.anchor, today);
            const { actions, dropped } = rebaseActions(res.data.actions, shift);
            dispatch({ t: 'load', data: { ...res.data, actions } });
            setNotice(
              shift === 0
                ? null
                : {
                    kind: 'info',
                    text: `This scenario was shared on ${fmtDate(parseIsoDate(res.data.anchor))}. Actions keep their calendar dates${dropped ? `; ${dropped} that had already finished ${dropped === 1 ? 'was' : 'were'} removed` : ''}. The bed state is as it was entered that day.`,
                  },
            );
          } else
            setNotice({
              kind: 'error',
              text: `Could not open the shared scenario. ${res.error} Showing your saved scenario instead.`,
            });
          // Drop the token so later edits are not confused with the shared version.
          history.replaceState(null, '', `#/${r}`);
        });
      }
    };
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => {
      alive = false;
      window.removeEventListener('hashchange', onHash);
    };
  }, [today]);

  // A tab left open past midnight would keep forecasting from yesterday: offer a reload.
  useEffect(() => {
    const check = () => setDayChanged(todayMidnight().getTime() !== today.getTime());
    const t = window.setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', check);
    };
  }, [today]);

  useEffect(() => {
    document.title = `${TABS.find(([r]) => r === route)?.[1] ?? 'Forecast'} · Bed State Forecaster`;
  }, [route]);

  useEffect(() => saveLocal(state, today), [state, today]);

  const input = useMemo<ScenarioInput>(
    () => ({
      params: state.params,
      actions: state.actions,
      horizon: state.horizon,
      runs: state.runs,
      seed: state.seed,
      startDate: today,
    }),
    [state.params, state.actions, state.horizon, state.runs, state.seed, today],
  );
  const sim = useSimulation(input);

  return (
    <>
      <a
        className="skip"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="top">
        <div className="brand">
          <h1>Bed State Forecaster</h1>
          <span className="site">General &amp; acute beds · {state.site}</span>
          <span className="demo-pill" title="Figures are synthetic until you calibrate with your own history">
            Independent demo · synthetic data
          </span>
        </div>
        <div className="top-right">
          <nav className="tabs" aria-label="Views">
            {TABS.map(([r, label]) => (
              <a key={r} href={`#/${r}`} aria-current={route === r ? 'page' : undefined}>
                {label}
              </a>
            ))}
          </nav>
          <ThemeSelect />
        </div>
      </header>
      {(notice || dayChanged) && (
        <div className="wrap" style={{ paddingBottom: 0 }}>
          {dayChanged && (
            <div className="notice" role="status">
              <b>It is now a new day.</b> Reload to forecast from today.{' '}
              <button type="button" className="btn" onClick={() => window.location.reload()}>
                Reload
              </button>
            </div>
          )}
          {notice && (
            <div
              className={`notice ${notice.kind === 'error' ? 'error' : ''}`}
              role={notice.kind === 'error' ? 'alert' : 'status'}
            >
              {notice.text}{' '}
              <button type="button" className="btn" onClick={() => setNotice(null)}>
                Dismiss
              </button>
            </div>
          )}
        </div>
      )}
      <main tabIndex={-1} id={route === 'forecast' ? undefined : 'main-content'}>
        {route === 'forecast' && <Forecast state={state} dispatch={dispatch} today={today} sim={sim} />}
        <Suspense
          fallback={
            <div className="wrap">
              <p className="empty">Loading…</p>
            </div>
          }
        >
          {route === 'calibrate' && <Calibrate state={state} dispatch={dispatch} today={today} />}
          {route === 'method' && <Method state={state} sim={sim} today={today} />}
          {route === 'about' && <About />}
        </Suspense>
      </main>
      <footer className="foot">
        Independent demo using synthetic data. Not affiliated with the NHS or any trust. Not validated; not
        for operational or clinical decisions. Runs entirely in your browser: no data leaves this device.
        Built by Amirreza Nadimi Shahraki.
      </footer>
    </>
  );
}
