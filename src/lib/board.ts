import type { ScenarioResult } from '../engine/scenario';
import { actionLevers } from '../engine/sim';
import type { Params } from '../engine/types';

export type Scen = 'base' | 'act';

export interface BoardState {
  inp: number;
  nc: number;
  wait: number;
  waitP90: number;
  esc: number;
  closed: number;
  cap: number;
  pNoBed: number;
}

/** Median bed state for a night (0 = now) in one scenario. */
export function boardState(res: ScenarioResult, p: Params, day: number, scen: Scen): BoardState {
  if (day === 0) {
    return {
      inp: Math.round(p.occupied),
      nc: Math.round(p.nctrNow),
      wait: Math.round(p.waitingNow),
      waitP90: Math.round(p.waitingNow),
      esc: p.escalationOpen,
      closed: 0,
      cap: p.coreBeds + p.escalationOpen,
      pNoBed: p.waitingNow > 0 ? 1 : 0,
    };
  }
  const r = scen === 'act' ? res.withA : res.base;
  const list = scen === 'act' ? res.pressures.concat(res.acts) : res.pressures;
  const lv = actionLevers(list, day);
  const d = r.days[day - 1]!;
  return {
    inp: Math.round(d.inpatients.p50),
    nc: Math.round(d.nctr.p50),
    wait: Math.round(d.waiting.p50),
    waitP90: Math.round(d.waiting.p90),
    esc: p.escalationOpen + lv.esc,
    closed: lv.closed,
    cap: d.cap,
    pNoBed: d.pNoBed,
  };
}

/** Riskiest night with no action: the default night shown on the board. */
export function riskiestNight(res: ScenarioResult): number {
  let best = 1;
  let bp = -1;
  res.base.days.forEach((d, i) => {
    if (d.pNoBed > bp + 1e-9) {
      bp = d.pNoBed;
      best = i + 1;
    }
  });
  return best;
}
