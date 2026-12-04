// One set of allowed ranges for every model input, used by the input fields, the schema that
// validates saved state and shared links, and the clamp applied to calibration output.
import type { Params } from '../engine/types';

type Key = Exclude<keyof Params, 'dow'>;

export const PARAM_BOUNDS: Record<Key, readonly [min: number, max: number]> = {
  coreBeds: [1, 5000],
  escalationOpen: [0, 1000],
  occupied: [0, 10000],
  nctrNow: [0, 10000],
  waitingNow: [0, 2000],
  emergMean: [0, 5000],
  electiveWeekday: [0, 2000],
  electiveWeekend: [0, 2000],
  losEmerg: [0.1, 100],
  losElective: [0.1, 100],
  losCV: [0.05, 5],
  complexEmerg: [0, 1],
  complexElective: [0, 1],
  dischargeWeekday: [0, 1],
  dischargeSat: [0, 1],
  dischargeSun: [0, 1],
  nctrRateWeekday: [0, 1],
  nctrRateWeekend: [0, 1],
  edAttrition: [0, 1],
  demandCV: [0, 1],
};
export const DOW_BOUNDS = [0, 5] as const;

const clamp = (x: number, [lo, hi]: readonly [number, number], fallback: number) =>
  Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : fallback;

/** Brings every value into range (non-finite values fall back to `fallback`). Lists what changed. */
export function clampParams(p: Params, fallback: Params): { params: Params; clamped: string[] } {
  const out = { ...p, dow: p.dow.slice() };
  const clamped: string[] = [];
  for (const k of Object.keys(PARAM_BOUNDS) as Key[]) {
    const v = clamp(p[k], PARAM_BOUNDS[k], fallback[k]);
    if (v !== p[k]) clamped.push(k);
    out[k] = v;
  }
  out.dow = p.dow.map((v, i) => clamp(v, DOW_BOUNDS, fallback.dow[i] ?? 1));
  if (out.dow.some((v, i) => v !== p.dow[i])) clamped.push('dow');
  return { params: out, clamped };
}
