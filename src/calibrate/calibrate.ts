// Calibration from daily history, ported from the prototype.
import { DEFAULT_PARAMS, defaultParams } from '../engine/params';
import { addDays, dowIndex, runOnce, simulate } from '../engine/sim';
import type { Params } from '../engine/types';
import { fmt0, fmt1, isoDate, pctTxt } from '../lib/format';
import { clampParams } from '../state/bounds';
import { parseHistoryCsv, TEMPLATE } from './csv';

const mean = (a: readonly number[]): number => a.reduce((s, x) => s + x, 0) / a.length;

export interface CalibrationResult {
  p: Params;
  out: [string, string][];
  note: string;
  n: number;
  from: Date;
  to: Date;
}

/** One simulated 8-week path of the default hospital (with 640 beds), ending yesterday. */
export function exampleHistory(today: Date): string {
  const days = 56;
  const start = addDays(today, -days);
  const run = runOnce({ ...defaultParams(), coreBeds: 640 }, [], days, start, 0, 99);
  let csv = TEMPLATE;
  run.forEach((s, i) => {
    csv += `${isoDate(addDays(start, i))},${s.admittedE},${s.admittedEl},${s.discharged},${s.inpatients},${s.nctr}\n`;
  });
  return csv;
}

/** Long-run median inpatients with unlimited beds. */
export function steadyInpatients(p: Params, startDate: Date): number {
  const r = simulate({ ...p, coreBeds: 20000, escalationOpen: 0, waitingNow: 0 }, [], {
    horizon: 42,
    runs: 40,
    seed: 777,
    startDate,
  });
  return mean(r.days.slice(14).map((d) => d.inpatients.p50));
}

export function calibrate(text: string, current: Params, today: Date): CalibrationResult {
  const { rows, has } = parseHistoryCsv(text);
  const p: Params = { ...current, dow: current.dow.slice() };
  const out: [string, string][] = [];
  p.emergMean = mean(rows.map((r) => r.em));
  const byDow: number[][] = Array.from({ length: 7 }, () => []);
  rows.forEach((r) => byDow[dowIndex(r.d)]!.push(r.em));
  if (p.emergMean > 0) {
    p.dow = byDow.map((a) => (a.length ? mean(a) / p.emergMean : 1));
    const sdow = p.dow.reduce((s, x) => s + x, 0) / 7;
    p.dow = p.dow.map((x) => x / sdow);
  } else p.dow = [1, 1, 1, 1, 1, 1, 1]; // no emergency admissions: no weekday pattern to estimate
  out.push(['Emergency admissions per day', fmt1(p.emergMean)]);
  out.push(['Day-of-week factors (Mon–Sun)', p.dow.map((x) => x.toFixed(2)).join(' · ')]);
  if (has.el) {
    const wk = rows.filter((r) => dowIndex(r.d) < 5 && Number.isFinite(r.el)).map((r) => r.el);
    const we = rows.filter((r) => dowIndex(r.d) >= 5 && Number.isFinite(r.el)).map((r) => r.el);
    if (wk.length) p.electiveWeekday = mean(wk);
    if (we.length) p.electiveWeekend = mean(we);
    out.push([
      'Elective inpatients, weekday / weekend day',
      `${fmt1(p.electiveWeekday)} / ${fmt1(p.electiveWeekend)}`,
    ]);
  }
  if (has.dis) {
    const dw = rows.filter((r) => dowIndex(r.d) < 5 && Number.isFinite(r.dis)).map((r) => r.dis);
    const ds = rows.filter((r) => dowIndex(r.d) === 5 && Number.isFinite(r.dis)).map((r) => r.dis);
    const du = rows.filter((r) => dowIndex(r.d) === 6 && Number.isFinite(r.dis)).map((r) => r.dis);
    if (dw.length && ds.length && du.length) {
      const base = mean(dw);
      if (base > 0) {
        p.dischargeSat = Math.min(p.dischargeWeekday, Math.max(0.1, (p.dischargeWeekday * mean(ds)) / base));
        p.dischargeSun = Math.min(p.dischargeWeekday, Math.max(0.1, (p.dischargeWeekday * mean(du)) / base));
        out.push([
          'Saturday / Sunday discharges vs weekday',
          `${pctTxt(mean(ds) / base, 0)} / ${pctTxt(mean(du) / base, 0)}`,
        ]);
      }
    }
  }
  let note = '';
  const occRows = rows.filter((r) => Number.isFinite(r.occ));
  if (has.occ && occRows.length) {
    const L = mean(occRows.map((r) => r.occ));
    const lam = p.emergMean + (5 * p.electiveWeekday + 2 * p.electiveWeekend) / 7;
    const W = L / lam;
    out.push(["Little's law: average stay W = L ÷ λ", `${fmt0(L)} ÷ ${fmt1(lam)} = ${fmt1(W)} days`]);
    const ncRows = rows.filter((r) => Number.isFinite(r.nctr) && Number.isFinite(r.occ) && r.occ > 0);
    if (has.nctr && ncRows.length)
      out.push(['NCTR share of inpatients', pctTxt(mean(ncRows.map((r) => r.nctr / r.occ)))]);
    // Bisection on emergency stay so simulated long-run inpatients match L.
    let lo = 0.8;
    let hi = 20;
    const nctrRows = rows.filter((r) => Number.isFinite(r.nctr));
    const trial: Params = {
      ...p,
      occupied: Math.round(L),
      nctrNow: has.nctr && nctrRows.length ? Math.round(mean(nctrRows.map((r) => r.nctr))) : p.nctrNow,
    };
    for (let k = 0; k < 14; k++) {
      const mid = (lo + hi) / 2;
      trial.losEmerg = mid;
      if (steadyInpatients(trial, today) > L) hi = mid;
      else lo = mid;
    }
    p.losEmerg = Math.round(((lo + hi) / 2) * 100) / 100;
    out.push(['Emergency stay to medically ready (fitted)', `${fmt1(p.losEmerg)} days`]);
    const lastRow = rows[rows.length - 1]!;
    if (Number.isFinite(lastRow.occ)) {
      p.occupied = Math.round(lastRow.occ);
      note = `Bed state now set from the last row (${isoDate(lastRow.d)}).`;
    }
    if (has.nctr && Number.isFinite(lastRow.nctr)) p.nctrNow = Math.round(lastRow.nctr);
  } else {
    note = 'No occupied_beds column, so length of stay was left as it was.';
  }
  // Keep every value inside the ranges the app accepts, so it can be saved and shared.
  const { params, clamped } = clampParams(p, current);
  if (clamped.length)
    note += `${note ? ' ' : ''}Some estimates were outside the range the model accepts and were capped: ${clamped.join(', ')}.`;
  return { p: params, out, note, n: rows.length, from: rows[0]!.d, to: rows[rows.length - 1]!.d };
}

export const TRUE_EXAMPLE_LOS = DEFAULT_PARAMS.losEmerg;
