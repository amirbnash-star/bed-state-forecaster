import { describe, expect, it } from 'vitest';
import { runScenario } from '../src/engine/scenario';
import { nightTableCsv } from '../src/lib/export';
import { buildBrief } from '../src/lib/text';
import { initialState } from '../src/state/store';

const today = new Date(2026, 10, 20);
const s = initialState(today);
const res = runScenario({ ...s, startDate: today, runs: 200 });

describe('exports', () => {
  it('night table CSV has one row per night per scenario and only numbers/dates/labels', () => {
    const lines = nightTableCsv(res.withA, res.base).trim().split('\n');
    expect(lines).toHaveLength(1 + 2 * s.horizon);
    for (const l of lines.slice(1)) {
      const cells = l.split(',');
      expect(cells[0]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(cells[1]).toMatch(/^(no_action|with_actions)$/);
      for (const c of cells.slice(2)) expect(c).toMatch(/^-?\d+(\.\d+)?$/);
    }
  });

  it('brief names the window, both scenarios and the disclaimer', () => {
    const t = buildBrief({
      res,
      params: s.params,
      site: 'Demo General Hospital',
      horizon: 14,
      runs: 200,
      today,
    });
    expect(t).toMatch(
      /^Demo General Hospital · G&A bed state forecast, Fri 20 Nov to Thu 3 Dec \(14 nights, 200 simulations\)/,
    );
    expect(t).toMatch(/No action: .* nights expected with no free bed/);
    expect(t).toMatch(/With 3 actions:/);
    expect(t).toMatch(/Not for operational or clinical decisions/);
  });
});
