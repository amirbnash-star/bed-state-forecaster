import { describe, expect, it } from 'vitest';
import { defaultParams } from '../src/engine/params';
import { addDays, runOnce, simulate } from '../src/engine/sim';
import type { Action, Params } from '../src/engine/types';

const start = new Date(2026, 10, 18);
const act = (type: Action['type'], s: number, days: number, value: number): Action => ({
  id: 0,
  type,
  start: s,
  days,
  value,
  off: false,
});

describe('determinism', () => {
  it('gives identical results for the same seed', () => {
    const opts = { horizon: 14, runs: 100, seed: 42, startDate: start };
    const actions = [act('push', 1, 5, 8), act('surge', 3, 7, 10)];
    expect(simulate(defaultParams(), actions, opts)).toStrictEqual(simulate(defaultParams(), actions, opts));
  });

  it('gives different results for a different seed', () => {
    const a = simulate(defaultParams(), [], { horizon: 7, runs: 50, seed: 1, startDate: start });
    const b = simulate(defaultParams(), [], { horizon: 7, runs: 50, seed: 2, startDate: start });
    expect(a.summary).not.toStrictEqual(b.summary);
  });
});

describe('invariants on every night of every run', () => {
  const cases: { name: string; p: Params; actions: Action[] }[] = [
    { name: 'defaults', p: defaultParams(), actions: [] },
    {
      name: 'heavy pressure',
      p: { ...defaultParams(), occupied: 620, waitingNow: 40 },
      actions: [act('surge', 1, 28, 30), act('closure', 4, 6, 40)],
    },
    {
      name: 'all actions',
      p: defaultParams(),
      actions: [
        act('escalation', 2, 6, 30),
        act('push', 1, 28, 30),
        act('nctr', 1, 28, 20),
        act('vw', 1, 28, 20),
        act('parity', 1, 28, 100),
        act('defer', 1, 28, 100),
        act('avoid', 1, 28, 20),
      ],
    },
    {
      name: 'tiny hospital',
      p: {
        ...defaultParams(),
        coreBeds: 30,
        occupied: 30,
        nctrNow: 30,
        waitingNow: 5,
        emergMean: 6,
        electiveWeekday: 1,
      },
      actions: [act('closure', 3, 5, 10)],
    },
  ];

  for (const c of cases) {
    it(c.name, () => {
      for (let run = 0; run < 80; run++) {
        const nights = runOnce(c.p, c.actions, 28, start, run, 7);
        let capHasFallen = c.p.occupied > c.p.coreBeds + c.p.escalationOpen;
        let prevCap = c.p.coreBeds + c.p.escalationOpen;
        for (const s of nights) {
          for (const v of [
            s.inpatients,
            s.nctr,
            s.waiting,
            s.cancelled,
            s.deferred,
            s.discharged,
            s.admitted,
          ]) {
            expect(v).toBeGreaterThanOrEqual(0);
            expect(Number.isFinite(v)).toBe(true);
          }
          expect(s.nctr).toBeLessThanOrEqual(s.inpatients);
          expect(s.admitted).toBe(s.admittedE + s.admittedEl);
          // Beds can only be over-full after open beds have been taken away (a closure, or escalation
          // beds closing again); admissions never overfill a bed base.
          if (s.cap < prevCap) capHasFallen = true;
          if (!capHasFallen) expect(s.inpatients).toBeLessThanOrEqual(s.cap);
          else expect(s.admitted === 0 || s.inpatients <= s.cap).toBe(true);
          prevCap = s.cap;
        }
      }
    });
  }
});

describe('direction of each lever over 500 runs', () => {
  const opts = { horizon: 14, runs: 500, seed: 20261118, startDate: start };
  const p = defaultParams();
  const base = simulate(p, [], opts).summary.waitBedDays;

  it('baseline has some ED waiting to reduce', () => {
    expect(base).toBeGreaterThan(5);
  });

  const reducers: [string, Action][] = [
    ['escalation beds', act('escalation', 1, 14, 12)],
    ['discharge push', act('push', 1, 14, 8)],
    ['clearing NCTR', act('nctr', 1, 14, 4)],
  ];
  for (const [name, a] of reducers) {
    it(`${name} reduces expected ED waiting`, () => {
      const withA = simulate(p, [a], opts).summary.waitBedDays;
      expect(withA).toBeLessThan(base);
    });
  }

  it('a demand surge increases expected ED waiting', () => {
    expect(simulate(p, [act('surge', 1, 14, 8)], opts).summary.waitBedDays).toBeGreaterThan(base);
  });
});

// ---------- Little's law ----------
// Abramowitz & Stegun 7.1.26 (|error| < 1.5e-7).
function erf(x: number): number {
  const s = Math.sign(x);
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return s * y;
}
const lognormCdf = (x: number, mu: number, s: number): number =>
  x <= 0 ? 0 : 0.5 * (1 + erf((Math.log(x) - mu) / (s * Math.SQRT2)));

describe("Little's law with unlimited beds", () => {
  it('steady-state inpatients ≈ λW within 5%', () => {
    // A flat week so the analytic W is exact: no weekday pattern, one discharge rate, no demand uncertainty.
    const p: Params = {
      ...defaultParams(),
      coreBeds: 20000,
      escalationOpen: 0,
      waitingNow: 0,
      dow: [1, 1, 1, 1, 1, 1, 1],
      electiveWeekday: 0,
      electiveWeekend: 0,
      dischargeSat: 0.92,
      dischargeSun: 0.92,
      nctrRateWeekend: 0.17,
      demandCV: 0,
    };
    // Expected nights counted for one emergency patient. A stay X is ready on night ceil(X); then
    // simple patients leave with daily chance pd, complex ones join NCTR and leave with daily chance q.
    const s2 = Math.log(1 + p.losCV ** 2);
    const mu = Math.log(p.losEmerg) - s2 / 2;
    const s = Math.sqrt(s2);
    let eCeil = 0;
    for (let k = 0; k < 2000; k++) eCeil += 1 - lognormCdf(k, mu, s);
    const pd = p.dischargeWeekday;
    const q = p.nctrRateWeekday;
    const W = eCeil + (1 - p.complexEmerg) * ((1 - pd) / pd) + p.complexEmerg * ((1 - q) / q);

    // Start near steady state so the burn-in is short.
    const lambda = p.emergMean;
    const guess = Math.round(lambda * W);
    const p0 = { ...p, occupied: guess, nctrNow: Math.round(lambda * p.complexEmerg * (1 / q)) };
    const H = 140;
    const res = simulate(p0, [], { horizon: H, runs: 60, seed: 11, startDate: start });
    const window = res.days.slice(40);
    const L = window.reduce((a, d) => a + d.inpatients.p50, 0) / window.length;
    const lamSim = window.reduce((a, d) => a + d.admitted, 0) / window.length;

    expect(Math.abs(lamSim - lambda) / lambda).toBeLessThan(0.02);
    expect(Math.abs(L - lambda * W) / (lambda * W)).toBeLessThan(0.05);
  });
});

describe('performance', () => {
  it('500 runs × 14 nights in under 1 second', () => {
    const opts = { horizon: 14, runs: 500, seed: 3, startDate: addDays(start, 0) };
    simulate(defaultParams(), [], { ...opts, runs: 20 }); // warm up the JIT
    const t0 = performance.now();
    simulate(defaultParams(), [act('push', 1, 5, 8), act('surge', 2, 10, 8)], opts);
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});

describe('scenario jobs', () => {
  it('reused impact baseline is identical to simulating 300 runs separately', async () => {
    const { runScenario, IMPACT_RUNS } = await import('../src/engine/scenario');
    const actions = [act('push', 1, 5, 8), act('surge', 2, 10, 8), act('escalation', 3, 4, 12)];
    const input = { params: defaultParams(), actions, horizon: 14, runs: 500, seed: 9, startDate: start };
    const res = runScenario(input);
    const pressures = actions.filter((a) => a.type === 'surge');
    const opts = { horizon: 14, runs: IMPACT_RUNS, seed: 9, startDate: start };
    expect(res.baseI).toStrictEqual(simulate(defaultParams(), pressures, opts));
    expect(res.base).toStrictEqual(simulate(defaultParams(), pressures, { ...opts, runs: 500 }));
    expect(res.impacts.map((i) => i.action.type)).toEqual(['push', 'escalation']);
    expect(res.impactsPending).toBe(false);
  });
});

describe('no open beds', () => {
  it('flags the first night closures leave no open beds', async () => {
    const { nightWithNoBeds } = await import('../src/engine/scenario');
    const p = { ...defaultParams(), coreBeds: 20 };
    const input = (actions: Action[]) => ({
      params: p,
      actions,
      horizon: 14,
      runs: 10,
      seed: 1,
      startDate: start,
    });
    expect(nightWithNoBeds(input([act('closure', 4, 2, 14)]))).toBeNull();
    expect(nightWithNoBeds(input([act('closure', 4, 2, 20)]))).toBe(4);
    // escalation beds in the with-action scenario do not rescue the no-action one
    expect(nightWithNoBeds(input([act('closure', 2, 1, 20), act('escalation', 1, 5, 10)]))).toBe(2);
  });
});
