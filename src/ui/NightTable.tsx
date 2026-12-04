import { memo } from 'react';
import type { SimResult } from '../engine/types';
import { dowIndex } from '../engine/sim';
import { fmt0, fmt1, fmtDate, pctTxt } from '../lib/format';
import { downloadText, nightTableCsv } from '../lib/export';
import { LVL_COL, opelOcc } from '../lib/opel';
import type { Scen } from '../lib/board';

export const NightTable = memo(function NightTable({
  withA,
  base,
  scen,
  onScen,
  filename,
}: {
  withA: SimResult;
  base: SimResult;
  scen: Scen;
  onScen: (s: Scen) => void;
  filename: string;
}) {
  const r = scen === 'act' ? withA : base;
  return (
    <section className="card" aria-labelledby="h-tbl">
      <div className="card-head">
        <div>
          <h2 id="h-tbl">Night by night</h2>
          <p>Medians across simulations unless marked P90 (9 in 10 simulations are at or below it).</p>
        </div>
        <div className="row">
          <div className="seg" role="group" aria-label="Scenario in table">
            <button type="button" aria-pressed={scen === 'base'} onClick={() => onScen('base')}>
              No action
            </button>
            <button type="button" aria-pressed={scen === 'act'} onClick={() => onScen('act')}>
              With actions
            </button>
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => downloadText(filename, nightTableCsv(withA, base), 'text/csv')}
          >
            Download CSV
          </button>
        </div>
      </div>
      <div
        className="tbl-wrap"
        tabIndex={0}
        role="region"
        aria-label="Night by night table, scrolls sideways"
      >
        <table className="daily">
          <caption className="sr">
            Night by night forecast, {scen === 'act' ? 'with actions' : 'no action'}
          </caption>
          <thead>
            <tr>
              <th scope="col">Night</th>
              <th scope="col">Open beds</th>
              <th scope="col">Inpatients</th>
              <th scope="col">Occupancy</th>
              <th scope="col">NCTR</th>
              <th scope="col">Waiting in ED</th>
              <th scope="col">Waiting P90</th>
              <th scope="col">No free bed</th>
              <th scope="col">Electives lost</th>
              <th scope="col">OPEL occ. pts</th>
            </tr>
          </thead>
          <tbody>
            {r.days.map((d, i) => {
              const oo = opelOcc(d.occ.p50);
              return (
                <tr key={i} className={dowIndex(d.date) >= 5 ? 'wkend' : ''}>
                  <th
                    scope="row"
                    style={{ fontWeight: dowIndex(d.date) >= 5 ? 700 : 400, textAlign: 'left' }}
                  >
                    {fmtDate(d.date)}
                  </th>
                  <td>{fmt0(d.cap)}</td>
                  <td>{fmt0(d.inpatients.p50)}</td>
                  <td>{pctTxt(d.occ.p50)}</td>
                  <td>{fmt0(d.nctr.p50)}</td>
                  <td>{fmt0(d.waiting.p50)}</td>
                  <td>{fmt0(d.waiting.p90)}</td>
                  <td>{Math.round(d.pNoBed * 100)}%</td>
                  <td>{fmt1(d.cancelled + d.deferred)}</td>
                  <td>
                    <span className="pill">
                      <i className="lvl" style={{ background: LVL_COL[oo] }} aria-hidden="true" />
                      {oo}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
});
