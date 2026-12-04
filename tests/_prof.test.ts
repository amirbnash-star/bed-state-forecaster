import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { runScenario } from '../src/engine/scenario';
import { simulate } from '../src/engine/sim';
import { initialState } from '../src/state/store';
it('prof', () => {
  const today = new Date(2026, 10, 20);
  const s = initialState(today);
  const inp = { ...s, startDate: today };
  runScenario({ ...inp, runs: 50 });
  const out: string[] = [];
  for (const [runs, h] of [
    [500, 14],
    [1000, 28],
    [200, 7],
  ] as const) {
    const t = performance.now();
    const r = runScenario({ ...inp, runs, horizon: h });
    const ms = performance.now() - t;
    out.push(
      `runs=${runs} H=${h} total=${ms.toFixed(0)}ms base=${r.msBase.toFixed(0)}ms impacts=${r.impacts.length}`,
    );
  }
  const t = performance.now();
  for (let i = 0; i < 5; i++) simulate(s.params, [], { horizon: 14, runs: 500, seed: i, startDate: today });
  out.push(`simulate 500x14 avg=${((performance.now() - t) / 5).toFixed(0)}ms`);
  writeFileSync(
    '/tmp/claude-1000/-home-amir/84ed2698-e68f-4952-adb7-9e01b9fad7e0/scratchpad/prof.txt',
    out.join('\n'),
  );
});
