import { describe, expect, it } from 'vitest';
import { calibrate, exampleHistory, TRUE_EXAMPLE_LOS } from '../src/calibrate/calibrate';
import { CsvError, MAX_ROWS, parseDate, parseHistoryCsv, TEMPLATE } from '../src/calibrate/csv';
import { defaultParams } from '../src/engine/params';

const today = new Date(2026, 10, 20);

function csvOf(n: number, row = (i: number) => `${100 + (i % 5)},18,110,600,80`): string {
  let s = TEMPLATE;
  for (let i = 0; i < n; i++) {
    const d = new Date(2026, 0, 1 + i);
    s += `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')},${row(i)}\n`;
  }
  return s;
}

const errorOf = (fn: () => unknown): CsvError => {
  try {
    fn();
  } catch (e) {
    if (e instanceof CsvError) return e;
    throw e;
  }
  throw new Error('expected a CsvError');
};

describe('calibration on the example history', () => {
  it(`recovers the emergency stay within ±0.3 days of ${TRUE_EXAMPLE_LOS}`, () => {
    const res = calibrate(exampleHistory(today), defaultParams(), today);
    expect(Math.abs(res.p.losEmerg - TRUE_EXAMPLE_LOS)).toBeLessThanOrEqual(0.3);
    expect(res.n).toBe(56);
    expect(res.p.emergMean).toBeGreaterThan(80);
    expect(res.p.emergMean).toBeLessThan(110);
    expect(res.p.dow.reduce((a, b) => a + b, 0) / 7).toBeCloseTo(1, 10);
  });
});

describe('CSV parser', () => {
  it('reads a valid file, UK dates, quotes, BOM and CRLF', () => {
    const body = csvOf(28).replace(/\n/g, '\r\n');
    expect(parseHistoryCsv('﻿' + body).rows).toHaveLength(28);
    const uk =
      TEMPLATE +
      Array.from(
        { length: 28 },
        (_, i) => `"${String(i + 1).padStart(2, '0')}/02/2026",100,18,110,600,80`,
      ).join('\n');
    const r = parseHistoryCsv(uk.replace('29/02/2026', '01/03/2026'));
    expect(r.rows[0]!.d.getMonth()).toBe(1);
  });

  it('rejects missing required columns with their names', () => {
    const e = errorOf(() => parseHistoryCsv('day_of_year,admits\n1,2\n'));
    expect(e.message).toMatch(/date, emergency_admissions/);
  });

  it('allows optional columns to be absent', () => {
    let s = 'date,emergency_admissions\n';
    for (let i = 0; i < 28; i++) s += `2026-01-${String(i + 1).padStart(2, '0')},100\n`;
    expect(parseHistoryCsv(s).has).toEqual({ el: false, dis: false, occ: false, nctr: false });
  });

  it('rejects bad and impossible dates with the line number', () => {
    const e = errorOf(() => parseHistoryCsv(csvOf(30).replace('2026-01-05', '2026-02-30')));
    expect(e.details.join(' ')).toMatch(/Line 6: "2026-02-30" is not a date/);
    expect(errorOf(() => parseHistoryCsv(csvOf(30).replace('2026-01-05', '05-01-2026'))).details[0]).toMatch(
      /Line 6/,
    );
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('2026-1-5')?.getDate()).toBe(5);
  });

  it('rejects duplicate dates', () => {
    const e = errorOf(() => parseHistoryCsv(csvOf(30).replace('2026-01-05', '2026-01-04')));
    expect(e.details[0]).toMatch(/appears more than once/);
  });

  it('rejects non-numeric, negative, exponent and formula-like values', () => {
    for (const bad of ['abc', '-3', '1e3', '=1+1', '1,000']) {
      const e = errorOf(() => parseHistoryCsv(csvOf(30, () => `${bad},18,110,600,80`)));
      expect(e.message).toMatch(/could not be read/);
    }
  });

  it('rejects too few rows', () => {
    expect(errorOf(() => parseHistoryCsv(csvOf(20))).message).toMatch(/Found 20 days; at least 28/);
    expect(errorOf(() => parseHistoryCsv(TEMPLATE)).message).toMatch(/at least 28/);
  });

  it('rejects files over the row and size limits', () => {
    expect(errorOf(() => parseHistoryCsv(csvOf(MAX_ROWS + 1))).message).toMatch(/limit is 5,000/);
    expect(errorOf(() => parseHistoryCsv('x'.repeat(2 * 1024 * 1024 + 1))).message).toMatch(/2 MB/);
  });

  it('rejects NCTR above occupied beds', () => {
    const e = errorOf(() => parseHistoryCsv(csvOf(30, () => '100,18,110,60,80')));
    expect(e.details[0]).toMatch(/nctr \(80\) is more than occupied_beds \(60\)/);
  });

  it('caps the error list', () => {
    const e = errorOf(() => parseHistoryCsv(csvOf(40, () => 'x,18,110,600,80')));
    expect(e.details).toHaveLength(11);
    expect(e.details[10]).toBe('…and more.');
  });
});

describe('calibration robustness', () => {
  it('handles a history with no emergency admissions without NaN', () => {
    const res = calibrate(
      csvOf(28, () => '0,18,20,600,80'),
      defaultParams(),
      today,
    );
    expect(res.p.dow).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(
      Object.values(res.p)
        .flat()
        .every((v) => Number.isFinite(v)),
    ).toBe(true);
  });

  it('caps estimates outside the accepted range so they can be saved and shared', async () => {
    const { ParamsSchema } = await import('../src/state/schema');
    const res = calibrate(
      csvOf(28, () => '9000,18,20,12000,80'),
      defaultParams(),
      today,
    );
    expect(ParamsSchema.safeParse(res.p).success).toBe(true);
    expect(res.note).toMatch(/capped: .*emergMean/);
  });
});
