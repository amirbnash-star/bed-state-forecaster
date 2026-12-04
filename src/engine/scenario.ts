// The forecast the UI needs: no action, with actions, and each action on its own.
// Same results as recompute() in the prototype, split into independent jobs so a worker pool can
// run them in parallel. Pure, so it runs in workers and in tests.
import { ACTION_TYPES } from './params';
import { actionLevers, simulate, simulateRuns, summarise } from './sim';
import type { Action, Params, SimResult } from './types';

export interface ScenarioInput {
  params: Params;
  actions: Action[];
  horizon: number;
  runs: number;
  seed: number;
  startDate: Date;
}

export interface Impact {
  action: Action;
  result: SimResult;
}

export interface ScenarioResult {
  base: SimResult;
  withA: SimResult;
  /** No-action baseline at the impact run count (paired with `impacts`). */
  baseI: SimResult;
  impacts: Impact[];
  /** True while the per-action impacts are still being computed. */
  impactsPending: boolean;
  pressures: Action[];
  acts: Action[];
  /** Wall-clock time to the complete result, ms. */
  ms: number;
  /** Time for the no-action forecast alone (runs × horizon) inside its worker, ms. */
  msBase: number;
}

/** Each action's own effect is estimated with at most this many paired runs. */
export const IMPACT_RUNS = 300;

export type Job = { kind: 'base' } | { kind: 'withA' } | { kind: 'impact'; actionId: number };

export type JobOutput =
  | { kind: 'base'; base: SimResult; baseI: SimResult }
  | { kind: 'withA'; withA: SimResult }
  | { kind: 'impact'; actionId: number; result: SimResult };

export function splitActions(actions: readonly Action[]): { pressures: Action[]; acts: Action[] } {
  const live = actions.filter((a) => !a.off);
  return {
    pressures: live.filter((a) => ACTION_TYPES[a.type].kind === 'pressure'),
    acts: live.filter((a) => ACTION_TYPES[a.type].kind === 'action'),
  };
}

/** Actions whose own effect is shown: switched on and starting inside the window. */
export function impactActions(input: ScenarioInput): Action[] {
  return splitActions(input.actions).acts.filter((a) => a.start <= input.horizon);
}

export function jobsFor(input: ScenarioInput): Job[] {
  return [
    { kind: 'base' },
    { kind: 'withA' },
    ...impactActions(input).map((a) => ({ kind: 'impact' as const, actionId: a.id })),
  ];
}

export function runJob(input: ScenarioInput, job: Job): JobOutput {
  const { params: p, horizon: H, runs, seed, startDate } = input;
  const opts = { horizon: H, runs, seed, startDate };
  const { pressures, acts } = splitActions(input.actions);
  switch (job.kind) {
    case 'base': {
      // Run r depends only on (seed, r), so the impact baseline is the first IMPACT_RUNS runs of
      // this batch: identical to simulating it separately, at no extra cost.
      const all = simulateRuns(p, pressures, opts);
      const base = summarise(all, H, startDate);
      const baseI = runs <= IMPACT_RUNS ? base : summarise(all.slice(0, IMPACT_RUNS), H, startDate);
      return { kind: 'base', base, baseI };
    }
    case 'withA':
      return { kind: 'withA', withA: simulate(p, pressures.concat(acts), opts) };
    case 'impact': {
      const a = acts.find((x) => x.id === job.actionId);
      if (!a) throw new Error(`Unknown action ${job.actionId}`);
      const iopts = { ...opts, runs: Math.min(runs, IMPACT_RUNS) };
      return { kind: 'impact', actionId: a.id, result: simulate(p, pressures.concat([a]), iopts) };
    }
  }
}

/** Assemble job outputs into a result. Impacts missing from `outs` are reported as pending. */
export function assemble(
  input: ScenarioInput,
  outs: readonly JobOutput[],
  ms = 0,
  msBase = 0,
): ScenarioResult | null {
  const { pressures, acts } = splitActions(input.actions);
  let base: SimResult | undefined;
  let baseI: SimResult | undefined;
  let withA: SimResult | undefined;
  const byId = new Map<number, SimResult>();
  for (const o of outs) {
    if (o.kind === 'base') ({ base, baseI } = o);
    else if (o.kind === 'withA') withA = o.withA;
    else byId.set(o.actionId, o.result);
  }
  if (!base || !baseI || !withA) return null;
  const wanted = impactActions(input);
  const impacts = wanted.flatMap((a) => {
    const r = byId.get(a.id);
    return r ? [{ action: a, result: r }] : [];
  });
  return {
    base,
    withA,
    baseI,
    impacts,
    impactsPending: impacts.length < wanted.length,
    pressures,
    acts,
    ms,
    msBase,
  };
}

/**
 * First night (1-based) on which closures leave no open beds, or null. Occupancy is undefined with
 * no beds, so such a scenario is refused rather than simulated (the engine itself is unchanged).
 */
export function nightWithNoBeds(input: ScenarioInput): number | null {
  const { pressures, acts } = splitActions(input.actions);
  const cap0 = input.params.coreBeds + input.params.escalationOpen;
  for (let d = 1; d <= input.horizon; d++) {
    for (const list of [pressures, pressures.concat(acts)]) {
      const lv = actionLevers(list, d);
      if (cap0 + lv.esc - lv.closed <= 0) return d;
    }
  }
  return null;
}

/** Whole forecast in one thread (tests, and a fallback). */
export function runScenario(input: ScenarioInput): ScenarioResult {
  const t0 = performance.now();
  const outs: JobOutput[] = [];
  let msBase = 0;
  for (const job of jobsFor(input)) {
    const t = performance.now();
    outs.push(runJob(input, job));
    if (job.kind === 'base') msBase = performance.now() - t;
  }
  return assemble(input, outs, performance.now() - t0, msBase)!;
}
