import { addDays } from '../engine/sim';

export const fmtDate = (d: Date): string =>
  d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtDay = (d: Date): string => d.toLocaleDateString('en-GB', { weekday: 'short' });
export const fmtDm = (d: Date): string => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const fmt0 = (x: number): string => Math.round(x).toLocaleString('en-GB');
export const fmt1 = (x: number): string =>
  (Math.round(x * 10) / 10).toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const pctTxt = (x: number, dp = 1): string => (x * 100).toFixed(dp) + '%';
export const isoDate = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Local midnight today. */
export function todayMidnight(now = new Date()): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Night d (1-based) is the midnight that ends day d. */
export const nightDate = (today: Date, d: number): Date => addDays(today, d - 1);
