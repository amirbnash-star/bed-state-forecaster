import { memo } from 'react';
import type { ScenarioResult } from '../engine/scenario';
import { fmt0, fmt1, pctTxt } from '../lib/format';

type Fmt = 'pct' | 'one' | 'int';

function Tile({
  label,
  val,
  unit,
  baseVal,
  fmt,
  note,
}: {
  label: string;
  val: number;
  unit?: string;
  baseVal: number;
  fmt: Fmt;
  note?: string;
}) {
  const d = val - baseVal;
  const same = Math.abs(d) < (fmt === 'pct' ? 0.0005 : 0.05);
  const good = d < 0; // every tile is lower-is-better
  const f = (x: number) => (fmt === 'pct' ? pctTxt(x) : fmt === 'one' ? fmt1(x) : fmt0(x));
  const df = (x: number) =>
    fmt === 'pct'
      ? (Math.abs(x) * 100).toFixed(1) + ' pts'
      : fmt === 'one'
        ? fmt1(Math.abs(x))
        : fmt0(Math.abs(x));
  return (
    <div className="kpi">
      <div className="lab">{label}</div>
      <div className="val num">
        {f(val)}
        {unit ? (
          <>
            {' '}
            <small>{unit}</small>
          </>
        ) : null}
      </div>
      <div className="cmp">
        {same ? (
          'Same as no action'
        ) : (
          <>
            <span className={`delta ${good ? 'good' : 'bad'}`}>
              <span aria-hidden="true">{good ? '▼' : '▲'} </span>
              <span className="sr">{good ? 'Down' : 'Up'} </span>
              {df(d)}
            </span>{' '}
            vs {f(baseVal)} with no action
          </>
        )}
      </div>
      {note ? <div className="cmp muted">{note}</div> : null}
    </div>
  );
}

export const Kpis = memo(function Kpis({ res, horizon }: { res: ScenarioResult; horizon: number }) {
  const a = res.withA.summary;
  const b = res.base.summary;
  return (
    <section className="kpis" aria-label="Key figures, with actions compared with no action">
      <Tile
        label={`Nights with no free bed, next ${horizon}`}
        val={a.nightsNoBed}
        unit="expected"
        baseVal={b.nightsNoBed}
        fmt="one"
      />
      <Tile
        label="Patient-nights waiting in ED for a bed"
        val={a.waitBedDays}
        baseVal={b.waitBedDays}
        fmt="int"
      />
      <Tile
        label="Average G&A occupancy"
        val={a.meanOcc}
        baseVal={b.meanOcc}
        fmt="pct"
        note={`${fmt1(a.daysOver92)} of ${horizon} nights above 92%`}
      />
      <Tile
        label="Elective admissions lost"
        val={a.cancelled + a.deferred}
        baseVal={b.cancelled + b.deferred}
        fmt="int"
        note={`${fmt0(a.deferred)} deferred, ${fmt0(a.cancelled)} cancelled on the day`}
      />
    </section>
  );
});
