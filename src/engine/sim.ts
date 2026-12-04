// Patient-level Monte Carlo bed state simulation, ported line for line from bed-state-prototype.html.
// Pure functions, no DOM. The golden test checks this port gives identical output to the prototype.
import { mulberry32, normal, poissonFromZ, seedFor, stochRound } from './rng';
import type {
  Action,
  Levers,
  NightState,
  Params,
  RunSummary,
  SimOptions,
  SimResult,
  DaySummary,
} from './types';

/** Mon = 0 .. Sun = 6, in local time. */
export function dowIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function addDays(date: Date, n: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

/** Combine every action live on this day (day is 1-based). */
export function actionLevers(
  actions: readonly Pick<Action, 'type' | 'start' | 'days' | 'value' | 'off'>[],
  day: number,
): Levers {
  const lv: Levers = { esc: 0, closed: 0, push: 0, nctr: 0, vw: 0, parity: 0, electMult: 1, emergMult: 1 };
  for (const a of actions) {
    if (a.off) continue;
    if (day < a.start || day > a.start + a.days - 1) continue;
    const v = +a.value;
    switch (a.type) {
      case 'escalation':
        lv.esc += v;
        break;
      case 'closure':
        lv.closed += v;
        break;
      case 'push':
        lv.push += v;
        break;
      case 'nctr':
        lv.nctr += v;
        break;
      case 'vw':
        lv.vw += v;
        break;
      case 'parity':
        lv.parity = Math.max(lv.parity, v / 100);
        break;
      case 'defer':
        lv.electMult *= Math.max(0, 1 - v / 100);
        break;
      case 'avoid':
        lv.emergMult *= Math.max(0, 1 - v / 100);
        break;
      case 'surge':
        lv.emergMult *= 1 + v / 100;
        break;
    }
  }
  return lv;
}

export function lognormParams(mean: number, cv: number): { mu: number; s: number } {
  const s2 = Math.log(1 + cv * cv);
  return { mu: Math.log(mean) - s2 / 2, s: Math.sqrt(s2) };
}

type ActionLike = Pick<Action, 'type' | 'start' | 'days' | 'value' | 'off'>;

/** One simulation run over H nights. */
export function runOnce(
  p: Params,
  actions: readonly ActionLike[],
  H: number,
  startDate: Date,
  run: number,
  baseSeed: number,
): NightState[] {
  const cap0 = p.coreBeds + p.escalationOpen;
  const maxN = Math.max(64, Math.ceil((p.coreBeds + p.escalationOpen + 200) * 2));
  const rem = new Float64Array(maxN);
  const cx = new Uint8Array(maxN);
  let n = 0;
  let nctr: number;
  let queue = Math.max(0, Math.round(p.waitingNow));

  const E = lognormParams(p.losEmerg, p.losCV);
  const El = lognormParams(p.losElective, p.losCV);

  // Initial patients: residual stay from the length-biased lognormal (inspection paradox).
  const r0 = mulberry32(seedFor(baseSeed, run, 0, 0));
  nctr = Math.max(0, Math.min(Math.round(p.nctrNow), Math.round(p.occupied)));
  const acute0 = Math.max(0, Math.round(p.occupied) - nctr);
  for (let i = 0; i < acute0 && n < maxN; i++) {
    const L = Math.exp(E.mu + E.s * E.s + E.s * normal(r0));
    rem[n] = r0() * L;
    cx[n] = r0() < p.complexEmerg ? 1 : 0;
    n++;
  }
  // Run-level demand multiplier (overdispersion beyond Poisson).
  const sig = Math.sqrt(Math.log(1 + p.demandCV * p.demandCV));
  const runMult = Math.exp((-sig * sig) / 2 + sig * normal(r0));

  const out: NightState[] = new Array<NightState>(H);
  const remove = (i: number): void => {
    n--;
    rem[i] = rem[n]!;
    cx[i] = cx[n]!;
  };

  for (let d = 1; d <= H; d++) {
    const date = addDays(startDate, d - 1);
    const w = dowIndex(date);
    const weekend = w >= 5;
    const lv = actionLevers(actions, d);
    const rD = mulberry32(seedFor(baseSeed, run, d, 1));
    const rN = mulberry32(seedFor(baseSeed, run, d, 2));
    const rX = mulberry32(seedFor(baseSeed, run, d, 3));
    const rA = mulberry32(seedFor(baseSeed, run, d, 4));
    const rL = mulberry32(seedFor(baseSeed, run, d, 5));

    // 1. A day of care passes; ready patients go home or join the NCTR pool.
    let pd = w === 5 ? p.dischargeSat : w === 6 ? p.dischargeSun : p.dischargeWeekday;
    if (weekend && lv.parity > 0) pd = Math.max(pd, p.dischargeWeekday * lv.parity);
    let discharged = 0;
    for (let i = n - 1; i >= 0; i--) {
      rem[i] = rem[i]! - 1;
      if (rem[i]! <= 0) {
        if (cx[i]) {
          remove(i);
          nctr++;
        } else if (rD() < pd) {
          remove(i);
          discharged++;
        }
      }
    }
    // 2. NCTR pool leaves at its own (slower) rate.
    let q = weekend ? p.nctrRateWeekend : p.nctrRateWeekday;
    if (weekend && lv.parity > 0) q = Math.max(q, p.nctrRateWeekday * lv.parity);
    let left = 0;
    for (let k = 0; k < nctr; k++) if (rN() < q) left++;
    nctr -= left;
    const nctrExtra = Math.min(nctr, lv.nctr);
    nctr -= nctrExtra;
    discharged += left + nctrExtra;

    // 3. Criteria-led discharge push: patients ready within ~1.5 days.
    if (lv.push > 0) {
      let need = lv.push;
      for (let i = n - 1; i >= 0 && need > 0; i--) {
        if (!cx[i] && rem[i]! <= 1.5 && rX() < 0.85) {
          remove(i);
          need--;
          discharged++;
        }
      }
    }
    // 4. Virtual ward step-down: patients with 2+ days of care left.
    if (lv.vw > 0) {
      let need = lv.vw;
      for (let i = n - 1; i >= 0 && need > 0; i--) {
        if (!cx[i] && rem[i]! >= 2 && rX() < 0.5) {
          remove(i);
          need--;
          discharged++;
        }
      }
    }

    // 5. ED attrition, 6. arrivals, 7. bed allocation.
    const cap = cap0 + lv.esc - lv.closed;
    queue -= Math.round(queue * p.edAttrition);
    const lamE = p.emergMean * p.dow[w]! * runMult * lv.emergMult;
    const nE = poissonFromZ(lamE, normal(rA), rA);
    const elSched = weekend ? p.electiveWeekend : p.electiveWeekday;
    const nEl = stochRound(elSched * lv.electMult, rA);
    const deferred = elSched - elSched * lv.electMult;

    let free = Math.max(0, cap - (n + nctr));
    const wantE = queue + nE;
    const admitE = Math.min(free, wantE);
    queue = wantE - admitE;
    free -= admitE;
    const admitEl = Math.min(free, nEl);
    const cancelled = nEl - admitEl;

    // 8. New patients get lognormal stays.
    for (let k = 0; k < admitE && n < maxN; k++) {
      rem[n] = Math.exp(E.mu + E.s * normal(rL));
      cx[n] = rL() < p.complexEmerg ? 1 : 0;
      n++;
    }
    for (let k = 0; k < admitEl && n < maxN; k++) {
      rem[n] = Math.exp(El.mu + El.s * normal(rL));
      cx[n] = rL() < p.complexElective ? 1 : 0;
      n++;
    }

    out[d - 1] = {
      inpatients: n + nctr,
      nctr,
      waiting: queue,
      cap,
      cancelled,
      deferred,
      discharged,
      admitted: admitE + admitEl,
      admittedE: admitE,
      admittedEl: admitEl,
    };
  }
  return out;
}

/** Linear-interpolated quantile of an ascending array. */
export function pct(sorted: readonly number[], q: number): number {
  if (!sorted.length) return 0;
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (i - lo);
}

const asc = (x: number, y: number): number => x - y;

/** Many runs, summarised per night and per run. */
export function simulate(p: Params, actions: readonly ActionLike[], opts: SimOptions): SimResult {
  return summarise(simulateRuns(p, actions, opts), opts.horizon, opts.startDate);
}

/** The raw runs. Run r depends only on (seed, r), so the first k runs of a larger batch are exactly a k-run batch. */
export function simulateRuns(p: Params, actions: readonly ActionLike[], opts: SimOptions): NightState[][] {
  const seed = opts.seed >>> 0;
  const runs: NightState[][] = [];
  for (let r = 0; r < opts.runs; r++) runs.push(runOnce(p, actions, opts.horizon, opts.startDate, r, seed));
  return runs;
}

/** Per-night quantiles and run-level summary of a batch of runs (same arithmetic as the prototype). */
export function summarise(runs: readonly NightState[][], H: number, start: Date): SimResult {
  const R = runs.length;

  const days: DaySummary[] = [];
  for (let d = 0; d < H; d++) {
    const dem: number[] = [];
    const inp: number[] = [];
    const wait: number[] = [];
    const nc: number[] = [];
    const occ: number[] = [];
    let noBed = 0;
    let canc = 0;
    let defe = 0;
    let over98 = 0;
    let adm = 0;
    const cap = runs[0]![d]!.cap;
    for (const run of runs) {
      const s = run[d]!;
      dem.push(s.inpatients + s.waiting);
      inp.push(s.inpatients);
      wait.push(s.waiting);
      nc.push(s.nctr);
      occ.push(s.inpatients / s.cap);
      if (s.waiting > 0) noBed++;
      if (s.inpatients / s.cap > 0.98) over98++;
      canc += s.cancelled;
      defe += s.deferred;
      adm += s.admitted;
    }
    [dem, inp, wait, nc, occ].forEach((a) => a.sort(asc));
    days.push({
      date: addDays(start, d),
      cap,
      demand: { p10: pct(dem, 0.1), p50: pct(dem, 0.5), p90: pct(dem, 0.9) },
      inpatients: { p10: pct(inp, 0.1), p50: pct(inp, 0.5), p90: pct(inp, 0.9) },
      waiting: { p50: pct(wait, 0.5), p90: pct(wait, 0.9), mean: wait.reduce((a, b) => a + b, 0) / R },
      nctr: { p50: pct(nc, 0.5) },
      occ: { p50: pct(occ, 0.5) },
      pNoBed: noBed / R,
      pOver98: over98 / R,
      cancelled: canc / R,
      deferred: defe / R,
      admitted: adm / R,
    });
  }
  // Run-level metrics.
  let anyNoBed = 0;
  let waitDays = 0;
  let daysOver92 = 0;
  let cancelled = 0;
  let occSum = 0;
  const peaks: number[] = [];
  for (const run of runs) {
    let a = false;
    let pk = 0;
    for (const s of run) {
      if (s.waiting > 0) a = true;
      waitDays += s.waiting;
      const o = s.inpatients / s.cap;
      if (o > pk) pk = o;
      if (o > 0.92) daysOver92++;
      occSum += o;
      cancelled += s.cancelled;
    }
    if (a) anyNoBed++;
    peaks.push(pk);
  }
  peaks.sort(asc);
  const deferredTotal = days.reduce((a, d) => a + d.deferred, 0);
  const summary: RunSummary = {
    pAnyNoBed: anyNoBed / R,
    nightsNoBed: days.reduce((a, d) => a + d.pNoBed, 0),
    meanOcc: occSum / (R * H),
    waitBedDays: waitDays / R,
    peakOcc: pct(peaks, 0.5),
    daysOver92: daysOver92 / R,
    cancelled: cancelled / R,
    deferred: deferredTotal,
  };
  return { days, summary };
}
