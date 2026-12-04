import { useState, type Dispatch } from 'react';
import { ACTION_KEYS, ACTION_TYPES } from '../engine/params';
import type { Action, Params } from '../engine/types';
import { fmtDate, nightDate } from '../lib/format';
import { PARAM_BOUNDS } from '../state/bounds';
import { HORIZONS, RUN_OPTIONS } from '../state/schema';
import type { AppState, Msg } from '../state/store';
import { PRESETS } from '../state/presets';

type NowKey = 'coreBeds' | 'escalationOpen' | 'occupied' | 'nctrNow' | 'waitingNow';
const NOW_FIELDS: [NowKey, string][] = [
  ['coreBeds', 'Core G&A beds open'],
  ['escalationOpen', 'Escalation beds already open'],
  ['occupied', 'Patients in beds'],
  ['nctrNow', 'of whom no criteria to reside'],
  ['waitingNow', 'Waiting in ED for a bed (DTA)'],
];

export function NumberField({
  id,
  label,
  value,
  min = 0,
  max,
  step = 1,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min?: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  // Keep the typed text while it is being edited; follow outside changes (presets, calibration).
  const [txt, setTxt] = useState(String(value));
  const [prev, setPrev] = useState(value);
  if (!Object.is(value, prev)) {
    setPrev(value);
    if (!Object.is(parseFloat(txt), value)) setTxt(Number.isFinite(value) ? String(value) : '');
  }
  const v = parseFloat(txt);
  const invalid = !(Number.isFinite(v) && v >= min && v <= max);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={txt}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-err` : undefined}
        onChange={(e) => {
          setTxt(e.target.value);
          const n = parseFloat(e.target.value);
          if (Number.isFinite(n) && n >= min && n <= max) onChange(n);
        }}
      />
      {invalid && (
        <span id={`${id}-err`} className="act-note">
          Enter a number from {min} to {max}.
        </span>
      )}
    </div>
  );
}

function ActionCard({
  a,
  horizon,
  today,
  dispatch,
}: {
  a: Action;
  horizon: number;
  today: Date;
  dispatch: Dispatch<Msg>;
}) {
  const t = ACTION_TYPES[a.type];
  const upd = (patch: Partial<Action>) => dispatch({ t: 'updateAction', id: a.id, patch });
  const starts: number[] = [];
  for (let d = 1; d <= horizon; d++) starts.push(d);
  if (a.start > horizon) starts.push(a.start);
  return (
    <div
      className={`act ${t.kind === 'pressure' ? 'pressure' : ''} ${a.off ? 'off' : ''}`}
      role="group"
      aria-label={t.label}
    >
      <div className="act-head">
        <strong>{t.label}</strong>
        <label className="switch">
          <input type="checkbox" checked={!a.off} onChange={(e) => upd({ off: !e.target.checked })} />
          On<span className="sr"> – include {t.label} in the forecast</span>
        </label>
        <button
          className="icon-btn"
          type="button"
          aria-label={`Remove ${t.label}`}
          onClick={() => dispatch({ t: 'removeAction', id: a.id })}
        >
          ×
        </button>
      </div>
      <p className="act-blurb">{t.blurb}</p>
      <div className="act-val">
        <input
          type="range"
          id={`v-${a.id}`}
          min={t.min}
          max={t.max}
          step={t.step}
          value={a.value}
          aria-label={`${t.label}: ${t.unit}`}
          aria-valuetext={`${a.value} ${t.unit}`}
          onChange={(e) => upd({ value: +e.target.value })}
        />
        <output htmlFor={`v-${a.id}`} className="num">
          {a.value}
        </output>
      </div>
      <div className="act-unit">{t.unit}</div>
      <div className="act-when">
        <div className="field">
          <label htmlFor={`s-${a.id}`}>From night of</label>
          <select id={`s-${a.id}`} value={a.start} onChange={(e) => upd({ start: +e.target.value })}>
            {starts.map((d) => (
              <option key={d} value={d}>
                {fmtDate(nightDate(today, d))}
                {d > horizon ? ' (after window)' : ''}
              </option>
            ))}
          </select>
        </div>
        <NumberField
          id={`d-${a.id}`}
          label="For nights"
          value={a.days}
          min={1}
          max={28}
          onChange={(v) => upd({ days: Math.round(v) })}
        />
      </div>
      {a.start > horizon && (
        <div className="act-note">Starts after the forecast window, so it has no effect yet.</div>
      )}
    </div>
  );
}

export function Rail({
  state,
  dispatch,
  today,
  busyText,
  msBase,
}: {
  state: AppState;
  dispatch: Dispatch<Msg>;
  today: Date;
  busyText: string;
  msBase?: number | undefined;
}) {
  const acts = state.actions.filter((a) => ACTION_TYPES[a.type].kind === 'action');
  const pres = state.actions.filter((a) => ACTION_TYPES[a.type].kind === 'pressure');
  const setParam = (key: keyof Params, value: number) =>
    dispatch({ t: 'param', key: key as Exclude<keyof Params, 'dow'>, value });
  const chip = (kind: 'action' | 'pressure') =>
    ACTION_KEYS.filter((k) => ACTION_TYPES[k].kind === kind).map((k) => (
      <button
        key={k}
        type="button"
        className={`chip ${kind === 'pressure' ? 'pressure' : ''}`}
        onClick={() => dispatch({ t: 'addAction', type: k })}
      >
        + {ACTION_TYPES[k].label}
      </button>
    ));

  return (
    <aside className="rail" aria-label="Forecast inputs">
      <section className="card" aria-labelledby="h-now">
        <div className="card-head">
          <div>
            <div className="eyebrow">Step 1</div>
            <h2 id="h-now">Bed state now</h2>
          </div>
          <span className="muted">{fmtDate(today)}, 08:00</span>
        </div>
        <div className="fields">
          {NOW_FIELDS.map(([k, label]) => (
            <NumberField
              key={k}
              id={`in-${k}`}
              label={label}
              value={state.params[k]}
              min={PARAM_BOUNDS[k][0]}
              max={PARAM_BOUNDS[k][1]}
              onChange={(v) => setParam(k, v)}
            />
          ))}
          <div className="field">
            <label htmlFor="in-runs">Simulations</label>
            <select
              id="in-runs"
              value={state.runs}
              onChange={(e) => dispatch({ t: 'runs', runs: +e.target.value as AppState['runs'] })}
            >
              {RUN_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r.toLocaleString('en-GB')}
                  {r === 200 ? ' (fast)' : r === 1000 ? ' (precise)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <span className="muted" style={{ fontSize: 13 }} id="horizon-lab">
            Forecast window
          </span>
          <div className="seg" role="group" aria-labelledby="horizon-lab">
            {HORIZONS.map((h) => (
              <button
                key={h}
                type="button"
                aria-pressed={state.horizon === h}
                onClick={() => dispatch({ t: 'horizon', horizon: h })}
              >
                {h === 7 ? '7 nights' : h}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="h-acts">
        <div className="card-head">
          <div>
            <div className="eyebrow">Step 2</div>
            <h2 id="h-acts">Actions you could take</h2>
          </div>
        </div>
        <div className="acts">
          {acts.length ? (
            acts.map((a) => (
              <ActionCard key={a.id} a={a} horizon={state.horizon} today={today} dispatch={dispatch} />
            ))
          ) : (
            <div className="empty">No actions yet. Add one below to see its effect.</div>
          )}
        </div>
        <div className="sub-h">
          <span className="muted" style={{ fontSize: 13 }}>
            Add an action
          </span>
        </div>
        <div className="chips">{chip('action')}</div>
      </section>

      <section className="card" aria-labelledby="h-pres">
        <div className="card-head">
          <div>
            <div className="eyebrow">Step 3</div>
            <h2 id="h-pres">Pressures you expect</h2>
          </div>
          <p>Applied to both the no-action and with-action forecasts.</p>
        </div>
        <div className="acts">
          {pres.length ? (
            pres.map((a) => (
              <ActionCard key={a.id} a={a} horizon={state.horizon} today={today} dispatch={dispatch} />
            ))
          ) : (
            <div className="empty">No extra pressures. The forecast uses your usual demand pattern.</div>
          )}
        </div>
        <div className="sub-h">
          <span className="muted" style={{ fontSize: 13 }}>
            Add a pressure
          </span>
        </div>
        <div className="chips">{chip('pressure')}</div>
      </section>

      <section className="card" aria-labelledby="h-presets">
        <div className="card-head">
          <div>
            <h2 id="h-presets">Example scenarios</h2>
            <p>Load a ready-made scenario. It replaces your current inputs.</p>
          </div>
        </div>
        <div className="presets">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="btn"
              title={p.description}
              onClick={() => dispatch({ t: 'load', data: p.build(today) })}
            >
              {p.name}
            </button>
          ))}
          <button type="button" className="btn" onClick={() => dispatch({ t: 'resetScenario', today })}>
            Reset to example
          </button>
        </div>
      </section>
      <div className="busy" aria-live="polite" data-testid="busy" data-ms-base={msBase ?? ''}>
        {busyText}
      </div>
    </aside>
  );
}
