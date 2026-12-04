import { memo, type CSSProperties } from 'react';
import type { ScenarioResult } from '../engine/scenario';
import { fmtDate, fmtDay, nightDate } from '../lib/format';

const RAMP = [
  '#cde2fb',
  '#b7d3f6',
  '#9ec5f4',
  '#86b6ef',
  '#6da7ec',
  '#5598e7',
  '#3987e5',
  '#2a78d6',
  '#256abf',
  '#1c5cab',
  '#184f95',
  '#104281',
  '#0d366b',
];
function rampCol(p: number): { bg: string; fg: string } {
  const i = Math.min(RAMP.length - 1, Math.max(0, Math.round(p * (RAMP.length - 1))));
  return { bg: RAMP[i]!, fg: i >= 6 ? '#ffffff' : '#0b0b0b' };
}

interface Props {
  res: ScenarioResult;
  horizon: number;
  today: Date;
  selected: number;
  onSelect: (night: number) => void;
}

export const RiskStrip = memo(function RiskStrip({ res, horizon: H, today, selected, onSelect }: Props) {
  const cell = (p: number, i: number, scen: string) => {
    const date = fmtDate(nightDate(today, i));
    const low = p < 0.005;
    const c = rampCol(p);
    const style: CSSProperties = low
      ? { background: 'var(--surface-2)', color: 'var(--ink-3)' }
      : { background: c.bg, color: c.fg };
    const txt = low ? 'under 1%' : `${Math.round(p * 100)}%`;
    return (
      <button
        type="button"
        key={i}
        className={`risk-cell ${i === selected ? 'sel' : ''}`}
        style={style}
        aria-pressed={i === selected}
        aria-label={`${scen}, ${date}: ${txt} chance of no free bed. Show on board.`}
        title={`${date}: ${txt}`}
        onClick={() => onSelect(i)}
      >
        {low ? '0' : Math.round(p * 100)}
      </button>
    );
  };
  const nights = Array.from({ length: H }, (_, k) => k + 1);
  const vars = { '--n': H } as CSSProperties;
  return (
    <section className="card" aria-labelledby="h-risk">
      <div className="card-head">
        <div>
          <h2 id="h-risk">Chance of no free bed at midnight</h2>
          <p>
            Share of simulations where at least one admitted patient is still waiting in ED. Select a night to
            show it on the board. Numbers are percentages.
          </p>
        </div>
      </div>
      <div className="risk" style={vars}>
        <div className="risk-row" aria-hidden="true">
          <span />
          {nights.map((i) => {
            const d = nightDate(today, i);
            return (
              <div key={i} className="risk-hdr">
                <b>{fmtDay(d).slice(0, 2)}</b>
                <br />
                {d.getDate()}
              </div>
            );
          })}
        </div>
        <div className="risk-row" role="group" aria-label="No action">
          <span className="rl">No action</span>
          {res.base.days.map((d, k) => cell(d.pNoBed, k + 1, 'No action'))}
        </div>
        <div className="risk-row" role="group" aria-label="With actions">
          <span className="rl">With actions</span>
          {res.withA.days.map((d, k) => cell(d.pNoBed, k + 1, 'With actions'))}
        </div>
      </div>
      <div className="risk-scale" aria-hidden="true">
        <span>0%</span>
        <span className="bar">
          {RAMP.map((c) => (
            <i key={c} style={{ background: c }} />
          ))}
        </span>
        <span>100%</span>
      </div>
      <details className="as-table">
        <summary>Show as a table</summary>
        <div className="tbl-wrap">
          <table className="daily compact">
            <caption>Chance of no free bed at midnight</caption>
            <thead>
              <tr>
                <th scope="col">Night</th>
                <th scope="col">No action</th>
                <th scope="col">With actions</th>
              </tr>
            </thead>
            <tbody>
              {nights.map((i) => (
                <tr key={i}>
                  <th scope="row">{fmtDate(nightDate(today, i))}</th>
                  <td>{Math.round(res.base.days[i - 1]!.pNoBed * 100)}%</td>
                  <td>{Math.round(res.withA.days[i - 1]!.pNoBed * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
});
