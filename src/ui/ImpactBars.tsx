import { memo } from 'react';
import { ACTION_TYPES } from '../engine/params';
import { IMPACT_RUNS, type ScenarioResult } from '../engine/scenario';
import { fmt0, fmt1 } from '../lib/format';
import { actValueTxt, describeWhen, impactRows } from '../lib/text';

export const ImpactBars = memo(function ImpactBars({
  res,
  horizon,
  today,
}: {
  res: ScenarioResult;
  horizon: number;
  today: Date;
}) {
  const rows = impactRows(res);
  const mx = Math.max(1, ...rows.map((r) => r.saved));
  const meta = (r: (typeof rows)[number]) =>
    `${fmt1(Math.max(0, r.nights))} fewer nights with no free bed · occupancy ${r.occ >= 0 ? '−' : '+'}${(Math.abs(r.occ) * 100).toFixed(1)} pts` +
    (r.lost > 0.5
      ? ` · ${fmt0(r.lost)} more electives lost`
      : r.lost < -0.5
        ? ` · ${fmt0(-r.lost)} fewer elective cancellations`
        : '');
  return (
    <section className="card" aria-labelledby="h-imp">
      <div className="card-head">
        <div>
          <h2 id="h-imp">What each action buys you</h2>
          <p>
            Each action run on its own against the no-action forecast, same pressures and same simulated
            patients (up to {IMPACT_RUNS} paired simulations).
          </p>
        </div>
      </div>
      {!rows.length ? (
        <div className="empty" aria-live="polite">
          {res.impactsPending
            ? 'Calculating what each action buys you…'
            : 'Switch on or add an action to compare what each one buys you.'}
        </div>
      ) : (
        <>
          <div className="imp">
            <div className="muted" style={{ fontSize: 12.5 }}>
              Bar length: patient-nights waiting in ED avoided over the {horizon} nights
            </div>
            {rows.map((r) => (
              <div className="imp-row" key={r.action.id}>
                <div className="imp-name">
                  {ACTION_TYPES[r.action.type].label}
                  <small>
                    {actValueTxt(r.action)} · {describeWhen(r.action, today, horizon)}
                  </small>
                </div>
                <div className="imp-bar" aria-hidden="true">
                  <div className="imp-track">
                    <div
                      className="imp-fill"
                      style={{ width: `${((Math.max(0, r.saved) / mx) * 100).toFixed(1)}%` }}
                    />
                  </div>
                  <span className="imp-val">
                    {r.saved >= 0 ? '' : '−'}
                    {fmt0(Math.abs(r.saved))}
                  </span>
                </div>
                <div className="imp-meta">{meta(r)}</div>
              </div>
            ))}
          </div>
          <details className="as-table">
            <summary>Show as a table</summary>
            <div className="tbl-wrap">
              <table className="daily">
                <caption>Effect of each action on its own, against no action</caption>
                <thead>
                  <tr>
                    <th scope="col">Action</th>
                    <th scope="col">ED patient-nights avoided</th>
                    <th scope="col">Fewer nights with no free bed</th>
                    <th scope="col">Occupancy change</th>
                    <th scope="col">Extra electives lost</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.action.id}>
                      <th scope="row">
                        {ACTION_TYPES[r.action.type].label} ({actValueTxt(r.action)})
                      </th>
                      <td>{fmt0(r.saved)}</td>
                      <td>{fmt1(r.nights)}</td>
                      <td>
                        {r.occ >= 0 ? '−' : '+'}
                        {(Math.abs(r.occ) * 100).toFixed(1)} pts
                      </td>
                      <td>{fmt0(r.lost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
});
