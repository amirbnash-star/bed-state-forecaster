import { memo, type ReactNode } from 'react';
import { NARROW, useWidth } from './useWidth';
import type { ScenarioResult } from '../engine/scenario';
import { boardState, type Scen } from '../lib/board';
import type { Params } from '../engine/types';
import { fmt0, fmtDate, nightDate, pctTxt } from '../lib/format';
import { LVL_COL, NCTR_BAND, OCC_BAND, opelNctr, opelOcc, type OpelPoints } from '../lib/opel';

function OpelChip({ label, pts, band }: { label: string; pts: OpelPoints; band: string }) {
  return (
    <span className="opel-chip" title={`OPEL 2024–26 acute parameter: ${label.toLowerCase()} ${band}`}>
      <i className="lvl" style={{ background: LVL_COL[pts] }} aria-hidden="true" />
      {label} <b>{pts}</b> {pts === 1 ? 'pt' : 'pts'}
      <span className="sr"> (band {band})</span>
    </span>
  );
}

interface Props {
  res: ScenarioResult;
  params: Params;
  day: number;
  autoPicked: boolean;
  scen: Scen;
  horizon: number;
  today: Date;
  onDay: (d: number) => void;
  onScen: (s: Scen) => void;
}

export const BedBoard = memo(function BedBoard({
  res,
  params: p,
  day,
  autoPicked,
  scen,
  horizon,
  today,
  onDay,
  onScen,
}: Props) {
  const [wrapRef, wrapWidth] = useWidth<HTMLDivElement>();
  const s = boardState(res, p, day, scen);
  const core = Math.max(0, Math.round(p.coreBeds));
  const closed = Math.min(core, Math.round(s.closed));
  const escN = Math.max(0, Math.round(s.esc));
  const openN = core - closed + escN;
  const acute = Math.max(0, s.inp - s.nc);
  const occ = openN > 0 ? s.inp / openN : 0;
  const over = Math.max(0, s.inp - openN);
  const nctrShare = s.inp ? s.nc / s.inp : 0;
  const when = day === 0 ? 'Now' : day === 1 ? 'Tonight' : fmtDate(nightDate(today, day));
  const waiting = s.wait + over;

  const sub: string[] = [`${fmt0(s.nc)} medically fit and waiting for discharge (${pctTxt(nctrShare, 0)})`];
  if (day === 0) sub.push(`${fmt0(s.wait)} waiting in ED`);
  else
    sub.push(
      `${fmt0(s.wait)} waiting in ED (P90 ${fmt0(s.waitP90)})`,
      `${Math.round(s.pNoBed * 100)}% chance of no free bed`,
    );
  if (escN) sub.push(`${escN} escalation beds open`);
  if (closed) sub.push(`${closed} beds closed`);

  // ---- board geometry (same as the prototype) ----
  // Half as many columns on phones so each bed stays visible and labels stay readable.
  const narrow = wrapWidth < NARROW;
  const W = narrow ? 400 : 760;
  const cols = narrow ? 25 : 50;
  const pitch = W / cols;
  const cell = pitch - 3.4;
  const r = 2.2;
  const cellsAt = (n: number, y0: number) => Math.ceil(n / cols) * pitch + y0;
  const els: ReactNode[] = [];
  let fillIdx = 0;
  const fillFor = (): string | null => {
    const k = fillIdx++;
    if (k < s.nc) return 'var(--nctr)';
    if (k < s.nc + acute) return 'var(--accent)';
    return null;
  };
  const label = (y: number, text: string, key: string) => (
    <text key={key} x={0} y={y} fontSize={narrow ? 15 : 12} fill="var(--ink-2)" fontFamily="var(--font-body)">
      {text}
    </text>
  );
  let y = 18;
  els.push(label(12, `Core G&A beds · ${fmt0(core)}${closed ? ` (${closed} closed)` : ''}`, 'lc'));
  for (let i = 0; i < core; i++) {
    const cx = (i % cols) * pitch;
    const cy = y + Math.floor(i / cols) * pitch;
    if (i >= core - closed) {
      els.push(
        <rect
          key={`c${i}`}
          x={cx}
          y={cy}
          width={cell}
          height={cell}
          rx={r}
          fill="url(#hatch)"
          stroke="var(--ink-3)"
          strokeWidth={1}
        />,
      );
      continue;
    }
    const f = fillFor();
    els.push(
      f ? (
        <rect key={`c${i}`} className="board-cell" x={cx} y={cy} width={cell} height={cell} rx={r} fill={f} />
      ) : (
        <rect
          key={`c${i}`}
          className="board-cell"
          x={cx + 0.6}
          y={cy + 0.6}
          width={cell - 1.2}
          height={cell - 1.2}
          rx={r}
          fill="var(--free)"
          stroke="var(--ink-3)"
          strokeWidth={1.2}
        />
      ),
    );
  }
  y = cellsAt(core, y) + 10;
  if (escN > 0) {
    els.push(label(y + 12, `Escalation beds · ${escN}`, 'le'));
    y += 18;
    for (let i = 0; i < escN; i++) {
      const cx = (i % cols) * pitch;
      const cy = y + Math.floor(i / cols) * pitch;
      const f = fillFor();
      els.push(
        f ? (
          <rect
            key={`e${i}`}
            className="board-cell"
            x={cx}
            y={cy}
            width={cell}
            height={cell}
            rx={r}
            fill={f}
            stroke="var(--ink)"
            strokeWidth={1}
            strokeDasharray="2 1.5"
          />
        ) : (
          <rect
            key={`e${i}`}
            className="board-cell"
            x={cx + 0.6}
            y={cy + 0.6}
            width={cell - 1.2}
            height={cell - 1.2}
            rx={r}
            fill="var(--free)"
            stroke="var(--ink-3)"
            strokeWidth={1.2}
            strokeDasharray="2 1.5"
          />
        ),
      );
    }
    y = cellsAt(escN, y) + 10;
  }
  els.push(
    label(
      y + 12,
      `Waiting in ED for a bed · ${fmt0(waiting)}${over ? ` (incl. ${over} over open beds)` : ''}`,
      'lw',
    ),
  );
  y += 18;
  const shown = Math.min(waiting, cols * 2);
  if (waiting === 0) {
    els.push(
      <text
        key="none"
        x={0}
        y={y + 11}
        fontSize={narrow ? 15 : 12}
        fill="var(--ink-3)"
        fontFamily="var(--font-body)"
      >
        {day === 0 ? 'None' : 'None in the median simulation'}
      </text>,
    );
    y += pitch;
  } else {
    for (let i = 0; i < shown; i++) {
      const cx = (i % cols) * pitch + cell / 2;
      const cy = y + Math.floor(i / cols) * pitch + cell / 2;
      els.push(<circle key={`w${i}`} cx={cx} cy={cy} r={cell / 2} fill="var(--critical)" />);
    }
    if (waiting > shown)
      els.push(
        <text
          key="more"
          x={W}
          y={y + 2 * pitch + 12}
          fontSize={narrow ? 15 : 12}
          textAnchor="end"
          fill="var(--ink-2)"
        >
          +{waiting - shown} more
        </text>,
      );
    y = cellsAt(shown, y) + (waiting > shown ? 16 : 0);
  }

  const free = Math.max(0, openN - s.inp);
  const oo = opelOcc(occ);
  const on = opelNctr(nctrShare);
  const ariaBoard = `Bed board for ${when}: ${fmt0(s.inp)} patients in ${fmt0(openN)} open beds (${pctTxt(occ)}), ${fmt0(s.nc)} with no criteria to reside, ${fmt0(free)} free, ${closed} closed, ${fmt0(waiting)} waiting in ED.`;

  return (
    <section className="card hero" aria-labelledby="hero-title">
      <div className="hero-top">
        <div>
          <div className="eyebrow">
            {day === 0 ? 'Current bed state' : 'Midnight bed state, median simulation'}
            {autoPicked && day !== 0 ? ' · riskiest night with no action' : ''}
          </div>
          <h2 className="hero-title num" id="hero-title">
            {when}: {fmt0(s.inp)} <span className="of">in {fmt0(openN)} open beds</span> · {pctTxt(occ)}
          </h2>
          <div className="hero-sub">{sub.join(' · ')}</div>
        </div>
        <div className="hero-side">
          <div className="seg" role="group" aria-label="Scenario shown on the board">
            <button type="button" aria-pressed={scen === 'base'} onClick={() => onScen('base')}>
              No action
            </button>
            <button type="button" aria-pressed={scen === 'act'} onClick={() => onScen('act')}>
              With actions
            </button>
          </div>
          <div className="opel" aria-label="OPEL points for this night">
            <OpelChip label="Bed occupancy" pts={oo} band={OCC_BAND[oo]} />
            <OpelChip label="NCTR" pts={on} band={NCTR_BAND[on]} />
          </div>
        </div>
      </div>
      <div className="board-wrap" ref={wrapRef}>
        <svg viewBox={`0 0 ${W} ${Math.ceil(y + 4)}`} role="img" aria-label={ariaBoard}>
          <defs>
            <pattern
              id="hatch"
              width={4}
              height={4}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width={4} height={4} fill="var(--surface-2)" />
              <line x1={0} y1={0} x2={0} y2={4} stroke="var(--ink-3)" strokeWidth={1.5} />
            </pattern>
          </defs>
          {els}
        </svg>
      </div>
      <div className="legend" aria-hidden="true">
        <span>
          <i className="sw" style={{ background: 'var(--accent)' }} />
          In active care
        </span>
        <span>
          <i className="sw" style={{ background: 'var(--nctr)' }} />
          No criteria to reside
        </span>
        <span>
          <i className="sw free" />
          Free bed
        </span>
        <span>
          <i className="sw closed" />
          Closed
        </span>
        <span>
          <i className="sw esc" />
          Escalation bed
        </span>
        <span>
          <i className="sw wait" />
          Waiting in ED for a bed
        </span>
      </div>
      <details className="as-table">
        <summary>Show board as a table</summary>
        <div className="tbl-wrap">
          <table className="daily compact">
            <caption>Bed state for {when}</caption>
            <tbody>
              {(
                [
                  ['Open beds', fmt0(openN)],
                  ['Core beds', fmt0(core)],
                  ['Escalation beds', fmt0(escN)],
                  ['Closed beds', fmt0(closed)],
                  ['Patients in beds', fmt0(s.inp)],
                  ['In active care', fmt0(acute)],
                  ['No criteria to reside', fmt0(s.nc)],
                  ['Free beds', fmt0(free)],
                  ['Waiting in ED for a bed', fmt0(waiting)],
                  ['Occupancy', pctTxt(occ)],
                  ['OPEL occupancy points', `${oo} (${OCC_BAND[oo]})`],
                  ['OPEL NCTR points', `${on} (${NCTR_BAND[on]})`],
                ] as const
              ).map(([k, v]) => (
                <tr key={k}>
                  <th scope="row">{k}</th>
                  <td>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <div className="scrub">
        <label htmlFor="dayScrub" className="muted" style={{ fontSize: 13 }}>
          Night
        </label>
        <input
          id="dayScrub"
          type="range"
          min={0}
          max={horizon}
          step={1}
          value={day}
          aria-valuetext={day === 0 ? 'Now' : fmtDate(nightDate(today, day))}
          onChange={(e) => onDay(+e.target.value)}
        />
        <span className="scrub-date" aria-hidden="true">
          {day === 0 ? 'Now, 08:00' : fmtDate(nightDate(today, day))}
        </span>
      </div>
    </section>
  );
});
