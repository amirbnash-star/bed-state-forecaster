import { useRef, useState, type KeyboardEvent, type PointerEvent, memo } from 'react';
import { NARROW, useWidth } from './useWidth';
import type { ScenarioResult } from '../engine/scenario';
import { dowIndex } from '../engine/sim';
import type { Params } from '../engine/types';
import { fmt0, fmtDate, fmtDay, nightDate, pctTxt } from '../lib/format';

interface Pt {
  p10: number;
  p50: number;
  p90: number;
  cap: number;
}

function niceStep(range: number, target: number): number {
  const raw = range / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
}

interface Props {
  res: ScenarioResult;
  params: Params;
  horizon: number;
  today: Date;
  selected: number;
  onSelect: (night: number) => void;
}

export const FanChart = memo(function FanChart({
  res,
  params: p,
  horizon: H,
  today,
  selected,
  onSelect,
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [boxRef, boxWidth] = useWidth<HTMLDivElement>();
  const narrow = boxWidth < NARROW;
  const [hoverRaw, setHover] = useState<{ i: number; left: number; boxW: number } | null>(null);
  // A hover can outlive a shorter forecast (preset or shared link loaded while hovering): ignore it.
  const hover = hoverRaw && hoverRaw.i <= H ? hoverRaw : null;

  // Compact layout on phones: a smaller viewBox keeps text readable; end labels give way to the legend.
  const W = narrow ? 400 : 760;
  const Ht = narrow ? 260 : 300;
  const m = narrow ? { l: 40, r: 12, t: 12, b: 30 } : { l: 46, r: 92, t: 14, b: 34 };
  const iw = W - m.l - m.r;
  const ih = Ht - m.t - m.b;
  const now = { dem: p.occupied + p.waitingNow, cap: p.coreBeds + p.escalationOpen };
  const ser = (sc: ScenarioResult['base']): Pt[] => [
    { p10: now.dem, p50: now.dem, p90: now.dem, cap: now.cap },
    ...sc.days.map((d) => ({ p10: d.demand.p10, p50: d.demand.p50, p90: d.demand.p90, cap: d.cap })),
  ];
  const A = ser(res.withA);
  const B = ser(res.base);
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of A.concat(B)) {
    lo = Math.min(lo, s.p10, s.cap);
    hi = Math.max(hi, s.p90, s.cap);
  }
  const pad = Math.max(8, (hi - lo) * 0.08);
  const step = niceStep(hi - lo + 2 * pad, 5);
  lo = Math.floor((lo - pad) / step) * step;
  hi = Math.ceil((hi + pad) / step) * step;
  const x = (i: number) => m.l + (i / H) * iw;
  const y = (v: number) => m.t + ih - ((v - lo) / (hi - lo)) * ih;
  const f1 = (n: number) => n.toFixed(1);

  const grid: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) grid.push(v);
  const every = narrow ? (H <= 7 ? 2 : H <= 14 ? 4 : 7) : H <= 7 ? 1 : H <= 14 ? 2 : H <= 21 ? 3 : 4;
  const xTicks: number[] = [];
  for (let i = every; i <= H; i += every) xTicks.push(i);

  const band = (S: Pt[]) => {
    let d = S.map((s, i) => `${i ? 'L' : 'M'}${f1(x(i))},${f1(y(s.p90))}`).join('');
    for (let i = S.length - 1; i >= 0; i--) d += `L${f1(x(i))},${f1(y(S[i]!.p10))}`;
    return d + 'Z';
  };
  const line = (S: Pt[]) => S.map((s, i) => `${i ? 'L' : 'M'}${f1(x(i))},${f1(y(s.p50))}`).join('');
  const stepLine = (S: Pt[]) => {
    let d = `M${f1(x(0))},${f1(y(S[0]!.cap))}`;
    for (let i = 1; i < S.length; i++) {
      const xm = (x(i - 1) + x(i)) / 2;
      d += `L${f1(xm)},${f1(y(S[i - 1]!.cap))}L${f1(xm)},${f1(y(S[i]!.cap))}`;
    }
    return d + `L${f1(x(S.length - 1))},${f1(y(S[S.length - 1]!.cap))}`;
  };
  const capDiffers = A.some((s, i) => s.cap !== B[i]!.cap);
  const ends = [
    { t: 'No action', v: B[H]!.p50, c: 'var(--ink-2)' },
    { t: 'With actions', v: A[H]!.p50, c: 'var(--ink)' },
    { t: 'Open beds', v: A[H]!.cap, c: 'var(--ink-2)' },
  ]
    .map((e) => ({ ...e, yy: y(e.v) }))
    .sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < ends.length; i++)
    if (ends[i]!.yy - ends[i - 1]!.yy < 14) ends[i]!.yy = ends[i - 1]!.yy + 14;

  const idxAt = (clientX: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    const px = (clientX - r.left) * (W / r.width);
    return Math.max(0, Math.min(H, Math.round(((px - m.l) / iw) * H)));
  };
  const show = (i: number) => {
    const box = boxRef.current;
    const svg = svgRef.current;
    if (!box || !svg) return;
    const br = box.getBoundingClientRect();
    const sr = svg.getBoundingClientRect();
    setHover({ i, left: sr.left - br.left + x(i) * (sr.width / W), boxW: br.width });
  };
  const onMove = (e: PointerEvent) => show(idxAt(e.clientX));
  const onKey = (e: KeyboardEvent) => {
    const cur = hover?.i ?? selected;
    const next: Record<string, number> = {
      ArrowRight: Math.min(H, cur + 1),
      ArrowLeft: Math.max(0, cur - 1),
      Home: 0,
      End: H,
    };
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(cur);
    } else if (e.key in next) {
      e.preventDefault();
      show(next[e.key]!);
    }
  };

  const hi_ = hover?.i;
  const da = hi_ ? res.withA.days[hi_ - 1] : undefined;
  const db = hi_ ? res.base.days[hi_ - 1] : undefined;
  const tipW = 270;
  const tipLeft = hover
    ? Math.max(
        0,
        Math.min(hover.boxW - tipW, hover.left + (hover.left + 16 + tipW > hover.boxW ? -tipW - 16 : 16)),
      )
    : 0;

  return (
    <section className="card" aria-labelledby="h-fan">
      <div className="card-head">
        <div>
          <h2 id="h-fan">Patients needing a bed</h2>
          <p>
            Inpatients plus patients waiting in ED, at midnight. Lines are the median of all simulations;
            bands hold 80% of them.
          </p>
        </div>
        <div className="legend" aria-hidden="true">
          <span>
            <i className="key key-act" />
            With actions
          </span>
          <span>
            <i className="key dash" />
            No action
          </span>
          <span>
            <i className="key key-ink" />
            Open beds
          </span>
        </div>
      </div>
      <div className="chart-box" ref={boxRef}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${Ht}`}
          role="group"
          aria-label={`Fan chart of patients needing a bed over ${H} nights, with and without actions. Use the table below for the values.`}
        >
          <g aria-hidden="true">
            {grid.map((v) => (
              <g key={v}>
                <line
                  x1={m.l}
                  x2={m.l + iw}
                  y1={f1(y(v))}
                  y2={f1(y(v))}
                  stroke="var(--line)"
                  strokeWidth={1}
                />
                <text
                  x={m.l - 8}
                  y={f1(y(v) + 4)}
                  textAnchor="end"
                  fontSize={11.5}
                  fill="var(--ink-3)"
                  className="num"
                >
                  {fmt0(v)}
                </text>
              </g>
            ))}
            {Array.from({ length: H }, (_, k) => k + 1)
              .filter((i) => dowIndex(nightDate(today, i)) >= 5)
              .map((i) => (
                <rect
                  key={`we${i}`}
                  x={f1(x(i) - iw / H / 2)}
                  y={m.t}
                  width={f1(iw / H)}
                  height={ih}
                  fill="var(--surface-2)"
                />
              ))}
            <path d={band(B)} fill="var(--base-soft)" />
            <path d={band(A)} fill="var(--accent-soft)" />
            {capDiffers && (
              <path
                d={stepLine(B)}
                fill="none"
                stroke="var(--ink-3)"
                strokeWidth={1.5}
                strokeDasharray="3 3"
              />
            )}
            <path d={stepLine(A)} fill="none" stroke="var(--ink)" strokeWidth={1.5} />
            <path
              d={line(B)}
              fill="none"
              stroke="var(--base)"
              strokeWidth={2}
              strokeDasharray="5 4"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <path
              d={line(A)}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <circle
              cx={x(H)}
              cy={y(A[H]!.p50)}
              r={4}
              fill="var(--accent)"
              stroke="var(--surface)"
              strokeWidth={2}
            />
            {selected > 0 && (
              <line
                x1={x(selected)}
                x2={x(selected)}
                y1={m.t}
                y2={m.t + ih}
                stroke="var(--ink)"
                strokeWidth={1}
                strokeDasharray="2 3"
              />
            )}
            <text x={x(0)} y={m.t + ih + 18} textAnchor="middle" fontSize={11.5} fill="var(--ink-3)">
              Now
            </text>
            {xTicks.map((i) => {
              const dt = nightDate(today, i);
              return (
                <text
                  key={`xt${i}`}
                  x={f1(x(i))}
                  y={m.t + ih + 18}
                  textAnchor="middle"
                  fontSize={11.5}
                  fill="var(--ink-3)"
                >
                  {fmtDay(dt)} {dt.getDate()}
                </text>
              );
            })}
            {!narrow &&
              ends.map((e) => (
                <g key={e.t}>
                  <line x1={x(H) + 3} x2={x(H) + 10} y1={f1(y(e.v))} y2={f1(e.yy - 4)} stroke="var(--line)" />
                  <text x={x(H) + 12} y={f1(e.yy)} fontSize={12} fill={e.c} fontWeight={700}>
                    {e.t}
                  </text>
                </g>
              ))}
            {hover && (
              <>
                <line
                  x1={x(hover.i)}
                  x2={x(hover.i)}
                  y1={m.t}
                  y2={m.t + ih}
                  stroke="var(--ink-3)"
                  strokeWidth={1}
                />
                <circle
                  cx={x(hover.i)}
                  cy={y(A[hover.i]!.p50)}
                  r={4.5}
                  fill="var(--accent)"
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
                <circle
                  cx={x(hover.i)}
                  cy={y(B[hover.i]!.p50)}
                  r={4.5}
                  fill="var(--base)"
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              </>
            )}
          </g>
          <rect
            x={m.l - 10}
            y={m.t}
            width={iw + 20}
            height={ih}
            fill="transparent"
            style={{ cursor: 'crosshair' }}
            tabIndex={0}
            role="slider"
            aria-label="Inspect a night. Arrow keys move, Enter shows it on the bed board."
            aria-valuemin={0}
            aria-valuemax={H}
            aria-valuenow={hover?.i ?? selected}
            aria-valuetext={
              (hover?.i ?? selected) === 0 ? 'Now' : fmtDate(nightDate(today, hover?.i ?? selected))
            }
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
            onBlur={() => setHover(null)}
            onFocus={() => show(selected)}
            onKeyDown={onKey}
            onClick={(e) => onSelect(idxAt(e.clientX))}
          />
        </svg>
        {hover && (
          <div className="tip" style={{ left: tipLeft, width: tipW }} role="status">
            <h4>{hover.i ? `${fmtDate(nightDate(today, hover.i))}, midnight` : 'Now, 08:00'}</h4>
            <table>
              <tbody>
                <tr>
                  <td>
                    <span className="key key-act" />
                    With actions
                  </td>
                  <td>
                    {fmt0(A[hover.i]!.p50)}
                    {hover.i ? (
                      <span className="muted">
                        {' '}
                        ({fmt0(A[hover.i]!.p10)}–{fmt0(A[hover.i]!.p90)})
                      </span>
                    ) : null}
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="key dash" />
                    No action
                  </td>
                  <td>
                    {fmt0(B[hover.i]!.p50)}
                    {hover.i ? (
                      <span className="muted">
                        {' '}
                        ({fmt0(B[hover.i]!.p10)}–{fmt0(B[hover.i]!.p90)})
                      </span>
                    ) : null}
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="key key-ink" />
                    Open beds
                  </td>
                  <td>
                    {fmt0(A[hover.i]!.cap)}
                    {capDiffers && A[hover.i]!.cap !== B[hover.i]!.cap ? (
                      <span className="muted"> ({fmt0(B[hover.i]!.cap)} no action)</span>
                    ) : null}
                  </td>
                </tr>
                {da && db ? (
                  <>
                    <tr>
                      <td>Occupancy, with actions</td>
                      <td>{pctTxt(da.occ.p50)}</td>
                    </tr>
                    <tr>
                      <td>No free bed, with / without</td>
                      <td>
                        {Math.round(da.pNoBed * 100)}% / {Math.round(db.pNoBed * 100)}%
                      </td>
                    </tr>
                  </>
                ) : (
                  <tr>
                    <td>Occupancy</td>
                    <td>{pctTxt(A[0]!.cap ? p.occupied / A[0]!.cap : 0)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="chart-hint">
        Click a night, or focus the chart and use the arrow keys, to show it on the bed board.
      </div>
      <details className="as-table">
        <summary>Show chart as a table</summary>
        <div className="tbl-wrap">
          <table className="daily">
            <caption>Patients needing a bed at midnight (median, with 10th–90th percentile)</caption>
            <thead>
              <tr>
                <th scope="col">Night</th>
                <th scope="col">With actions</th>
                <th scope="col">P10–P90</th>
                <th scope="col">No action</th>
                <th scope="col">P10–P90</th>
                <th scope="col">Open beds, with actions</th>
                <th scope="col">Open beds, no action</th>
              </tr>
            </thead>
            <tbody>
              {A.map((s, i) => (
                <tr key={i}>
                  <th scope="row">{i ? fmtDate(nightDate(today, i)) : 'Now'}</th>
                  <td>{fmt0(s.p50)}</td>
                  <td>
                    {fmt0(s.p10)}–{fmt0(s.p90)}
                  </td>
                  <td>{fmt0(B[i]!.p50)}</td>
                  <td>
                    {fmt0(B[i]!.p10)}–{fmt0(B[i]!.p90)}
                  </td>
                  <td>{fmt0(s.cap)}</td>
                  <td>{fmt0(B[i]!.cap)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
});
