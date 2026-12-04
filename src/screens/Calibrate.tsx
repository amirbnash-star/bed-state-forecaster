import { useEffect, useRef, useState, type Dispatch } from 'react';
import type { CalibrateRequest, CalibrateResponse } from '../calibrate/calibrate.worker';
import CalWorker from '../calibrate/calibrate.worker?worker';
import { exampleHistory } from '../calibrate/calibrate';
import { MAX_BYTES, TEMPLATE } from '../calibrate/csv';
import type { Params } from '../engine/types';
import { copyText } from '../lib/clipboard';
import { fmtDate, isoDate } from '../lib/format';
import { DOW_BOUNDS, PARAM_BOUNDS } from '../state/bounds';
import type { AppState, Msg } from '../state/store';
import { DEFAULT_SITE } from '../state/store';
import { NumberField } from '../ui/Rail';

type Key = Exclude<keyof Params, 'dow'>;
// [key, label, display scale, step]; ranges come from PARAM_BOUNDS
const SETTINGS: { h: string; f: [Key, string, number, number][] }[] = [
  {
    h: 'Demand',
    f: [
      ['emergMean', 'Emergency admissions per day', 1, 0.1],
      ['electiveWeekday', 'Elective inpatients per weekday', 1, 0.1],
      ['electiveWeekend', 'Elective inpatients per weekend day', 1, 0.1],
      ['demandCV', 'Demand uncertainty (%)', 100, 1],
    ],
  },
  {
    h: 'Length of stay to medically ready',
    f: [
      ['losEmerg', 'Emergency mean (days)', 1, 0.1],
      ['losElective', 'Elective mean (days)', 1, 0.1],
      ['losCV', 'Variability (coefficient of variation)', 1, 0.05],
    ],
  },
  {
    h: 'Discharge',
    f: [
      ['complexEmerg', 'Emergency patients needing supported discharge (%)', 100, 1],
      ['complexElective', 'Elective patients needing supported discharge (%)', 100, 1],
      ['dischargeWeekday', 'Ready patients discharged same day, weekday (%)', 100, 1],
      ['dischargeSat', 'Same, Saturday (%)', 100, 1],
      ['dischargeSun', 'Same, Sunday (%)', 100, 1],
      ['nctrRateWeekday', 'NCTR patients leaving per weekday (%)', 100, 1],
      ['nctrRateWeekend', 'NCTR patients leaving per weekend day (%)', 100, 1],
      ['edAttrition', 'ED waiters leaving the queue per day (%)', 100, 1],
    ],
  },
];
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

type Outcome =
  | { kind: 'ok'; out: [string, string][]; note: string; n: number; from: Date; to: Date }
  | { kind: 'err'; error: string; details: string[] };

interface Props {
  state: AppState;
  dispatch: Dispatch<Msg>;
  today: Date;
}

export function Calibrate({ state, dispatch, today }: Props) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const p = state.params;

  useEffect(() => () => workerRef.current?.terminate(), []);

  const run = () => {
    setBusy('Fitting…');
    setOutcome(null);
    workerRef.current?.terminate();
    const w = new CalWorker();
    workerRef.current = w;
    w.onmessage = (ev: MessageEvent<CalibrateResponse>) => {
      const m = ev.data;
      w.terminate();
      if (m.ok) {
        const r = m.result;
        dispatch({
          t: 'params',
          params: r.p,
          calibrated: {
            n: r.n,
            from: isoDate(r.from),
            to: isoDate(r.to),
          },
        });
        setOutcome({ kind: 'ok', out: r.out, note: r.note, n: r.n, from: r.from, to: r.to });
        setBusy('Applied to the forecast.');
      } else {
        setOutcome({ kind: 'err', error: m.error, details: m.details });
        setBusy('');
      }
    };
    w.postMessage({ text, params: state.params, today } satisfies CalibrateRequest);
  };

  const onFile = (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_BYTES) {
      setOutcome({ kind: 'err', error: 'The file is larger than 2 MB. Use daily rows only.', details: [] });
      return;
    }
    const r = new FileReader();
    r.onload = () => {
      setText(typeof r.result === 'string' ? r.result : '');
      setOutcome(null);
    };
    r.onerror = () => setOutcome({ kind: 'err', error: 'The file could not be read.', details: [] });
    r.readAsText(f);
  };

  return (
    <div className="wrap" id="main-content" tabIndex={-1}>
      <div className="two">
        <section className="card" aria-labelledby="h-cal">
          <div className="card-head">
            <div>
              <h2 id="h-cal">Calibrate from your history</h2>
              <p>
                Daily figures for at least 4 weeks, one row per day. Columns: date, emergency_admissions,
                elective_admissions, discharges, occupied_beds, nctr. The last four are optional but improve
                the fit.
              </p>
            </div>
          </div>
          <div className="notice" role="note">
            <b>Aggregate daily counts only.</b> Never paste patient-identifiable data (names, NHS numbers,
            dates of birth or anything about individual patients). Your file is read and processed in this
            browser only and is never uploaded.
          </div>
          <div className="row">
            <label className="btn" htmlFor="csvFile" style={{ cursor: 'pointer' }}>
              Choose CSV file…
            </label>
            <input
              type="file"
              id="csvFile"
              className="sr"
              accept=".csv,text/csv,.txt"
              onChange={(e) => onFile(e.target.files?.[0])}
            />
            <button
              className="btn"
              type="button"
              onClick={() => {
                setText(exampleHistory(today));
                setOutcome(null);
              }}
            >
              Load example history
            </button>
          </div>
          <div style={{ marginTop: 10 }}>
            <label htmlFor="csvText" className="sr">
              History CSV
            </label>
            <textarea
              className="csv"
              id="csvText"
              spellCheck={false}
              maxLength={MAX_BYTES}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                'date,emergency_admissions,elective_admissions,discharges,occupied_beds,nctr\n2026-10-01,101,18,117,601,86'
              }
            />
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button
              className="btn primary"
              type="button"
              onClick={run}
              disabled={!text.trim() || busy === 'Fitting…'}
            >
              Calibrate and apply
            </button>
            <button
              className="btn"
              type="button"
              onClick={async () => {
                if (await copyText(TEMPLATE)) setBusy('Template header copied.');
                else {
                  setText(TEMPLATE);
                  setBusy('Clipboard blocked; template placed in the box.');
                }
              }}
            >
              Copy blank template
            </button>
            <span className="busy" aria-live="polite">
              {busy}
            </span>
          </div>
          <div className="cal-out" aria-live="polite">
            {outcome?.kind === 'err' && (
              <div role="alert">
                <span className="err">{outcome.error}</span>
                {outcome.details.length > 0 && (
                  <ul className="err-list">
                    {outcome.details.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {outcome?.kind === 'ok' && (
              <>
                <b>
                  Calibrated on {outcome.n} days, {fmtDate(outcome.from)} to {fmtDate(outcome.to)}.
                </b>{' '}
                {outcome.note}
                <dl>
                  {outcome.out.map(([k, v]) => (
                    <div key={k} style={{ display: 'contents' }}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            {!outcome && state.calibrated && (
              <p className="muted">
                Settings were last calibrated on {state.calibrated.n} days ({state.calibrated.from} to{' '}
                {state.calibrated.to}).
              </p>
            )}
          </div>
        </section>

        <section className="card" aria-labelledby="h-set">
          <div className="card-head">
            <div>
              <h2 id="h-set">Model settings</h2>
              <p>Calibration fills these in. You can also set them by hand.</p>
            </div>
            <button className="btn" type="button" onClick={() => dispatch({ t: 'resetParams' })}>
              Reset to defaults
            </button>
          </div>
          <div className="field" style={{ maxWidth: 320 }}>
            <label htmlFor="siteInput">Hospital or site name (shown in the brief)</label>
            <input
              id="siteInput"
              type="text"
              maxLength={60}
              value={state.site === DEFAULT_SITE ? '' : state.site}
              placeholder={DEFAULT_SITE}
              onChange={(e) => dispatch({ t: 'site', site: e.target.value.slice(0, 60) || DEFAULT_SITE })}
            />
          </div>
          {SETTINGS.map((g) => (
            <div className="set-group" key={g.h}>
              <h3>{g.h}</h3>
              <div className="fields">
                {g.f.map(([k, label, sc, step]) => (
                  <NumberField
                    key={k}
                    id={`set-${k}`}
                    label={label}
                    value={Math.round(p[k] * sc * 1000) / 1000}
                    min={PARAM_BOUNDS[k][0] * sc}
                    max={PARAM_BOUNDS[k][1] * sc}
                    step={step}
                    onChange={(v) => dispatch({ t: 'param', key: k, value: v / sc })}
                  />
                ))}
              </div>
              {g.h === 'Demand' && (
                <fieldset style={{ border: 0, padding: 0, margin: '10px 0 0' }}>
                  <legend
                    className="field"
                    style={{ fontSize: 12.5, color: 'var(--ink-2)', marginBottom: 4 }}
                  >
                    Emergency day-of-week factors (1.00 = average day)
                  </legend>
                  <div className="dow">
                    {DOW.map((d, i) => (
                      <NumberField
                        key={d}
                        id={`dow-${i}`}
                        label={d}
                        value={Math.round(p.dow[i]! * 100) / 100}
                        max={DOW_BOUNDS[1]}
                        step={0.01}
                        onChange={(v) => dispatch({ t: 'dow', index: i, value: v })}
                      />
                    ))}
                  </div>
                </fieldset>
              )}
            </div>
          ))}
          <div className="set-group">
            <div className="fields">
              <NumberField
                id="set-seed"
                label="Random seed"
                value={state.seed}
                max={4294967295}
                onChange={(v) => dispatch({ t: 'seed', seed: Math.round(v) })}
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
