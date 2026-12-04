// Strict parser for daily aggregate history. Input is untrusted text: it is size-limited, every
// value is checked, and errors name the line so the user can fix their file.
import { dowIndex } from '../engine/sim';

export const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_ROWS = 5000;
export const MIN_ROWS = 28;
export const TEMPLATE = 'date,emergency_admissions,elective_admissions,discharges,occupied_beds,nctr\n';

export interface HistoryRow {
  d: Date;
  em: number;
  el: number;
  dis: number;
  occ: number;
  nctr: number;
}

export interface ParsedHistory {
  rows: HistoryRow[];
  has: { el: boolean; dis: boolean; occ: boolean; nctr: boolean };
}

export class CsvError extends Error {
  readonly details: string[];
  constructor(message: string, details: string[] = []) {
    super(message);
    this.name = 'CsvError';
    this.details = details;
  }
}

const ALIASES = {
  date: ['date', 'day'],
  em: ['emergency_admissions', 'emergency', 'emerg', 'non_elective', 'nonelective'],
  el: ['elective_admissions', 'elective', 'electives'],
  dis: ['discharges', 'discharged'],
  occ: ['occupied_beds', 'occupied', 'beds_occupied'],
  nctr: ['nctr', 'no_criteria_to_reside'],
} as const;

/** YYYY-MM-DD or DD/MM/YYYY (UK order). Rejects impossible dates such as 31/02/2026. */
export function parseDate(raw: string): Date | null {
  const s = raw.trim();
  let y: number, m: number, d: number;
  let mt = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (mt) [y, m, d] = [+mt[1]!, +mt[2]!, +mt[3]!];
  else {
    mt = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
    if (!mt) return null;
    [d, m, y] = [+mt[1]!, +mt[2]!, +mt[3]!];
  }
  if (y < 1990 || y > 2100) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

/** Non-negative decimal number, no exponent, thousands separators or units. Blank → NaN. */
export function parseCount(raw: string | undefined): number | 'bad' {
  const s = (raw ?? '').trim();
  if (s === '') return NaN;
  if (!/^\d{1,7}(\.\d{1,6})?$/.test(s)) return 'bad';
  return parseFloat(s);
}

const unquote = (s: string): string => {
  const t = s.trim();
  return t.length >= 2 && t.startsWith('"') && t.endsWith('"') ? t.slice(1, -1).trim() : t;
};

export function parseHistoryCsv(text: string): ParsedHistory {
  if (new Blob([text]).size > MAX_BYTES)
    throw new CsvError('The file is larger than 2 MB. Use daily rows only.');
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l, i) => ({ l: l.trim(), n: i + 1 }))
    .filter((x) => x.l !== '');
  if (lines.length < 2) throw new CsvError(`Paste a header row and at least ${MIN_ROWS} days of data.`);
  if (lines.length - 1 > MAX_ROWS)
    throw new CsvError(
      `The file has ${lines.length - 1} data rows; the limit is ${MAX_ROWS.toLocaleString('en-GB')}.`,
    );

  const hdr = lines[0]!.l
    .toLowerCase()
    .split(',')
    .map((h) => unquote(h).replace(/[^a-z_]/g, ''));
  const col = (names: readonly string[]) => hdr.findIndex((h) => names.includes(h));
  const c = {
    date: col(ALIASES.date),
    em: col(ALIASES.em),
    el: col(ALIASES.el),
    dis: col(ALIASES.dis),
    occ: col(ALIASES.occ),
    nctr: col(ALIASES.nctr),
  };
  const missing = [c.date < 0 ? 'date' : '', c.em < 0 ? 'emergency_admissions' : ''].filter(Boolean);
  if (missing.length)
    throw new CsvError(
      `Missing required column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. The header row must name the columns, e.g. ${TEMPLATE.trim()}`,
    );

  const errors: string[] = [];
  const rows: HistoryRow[] = [];
  const seen = new Set<number>();
  const note = (msg: string) => {
    if (errors.length < 10) errors.push(msg);
    else if (errors.length === 10) errors.push('…and more.');
  };
  for (let i = 1; i < lines.length; i++) {
    const { l, n } = lines[i]!;
    const v = l.split(',').map(unquote);
    if (v.length < hdr.length) {
      note(`Line ${n}: expected ${hdr.length} values, found ${v.length}.`);
      continue;
    }
    const d = parseDate(v[c.date] ?? '');
    if (!d) {
      note(`Line ${n}: "${(v[c.date] ?? '').slice(0, 20)}" is not a date. Use YYYY-MM-DD or DD/MM/YYYY.`);
      continue;
    }
    if (seen.has(d.getTime())) {
      note(`Line ${n}: date ${v[c.date]} appears more than once.`);
      continue;
    }
    seen.add(d.getTime());
    const get = (k: 'em' | 'el' | 'dis' | 'occ' | 'nctr', name: string, required: boolean): number => {
      if (c[k] < 0) return NaN;
      const x = parseCount(v[c[k]]);
      if (x === 'bad') {
        note(`Line ${n}: ${name} "${(v[c[k]] ?? '').slice(0, 20)}" is not a whole or decimal number ≥ 0.`);
        return NaN;
      }
      if (required && Number.isNaN(x)) note(`Line ${n}: ${name} is blank.`);
      return x;
    };
    const row: HistoryRow = {
      d,
      em: get('em', 'emergency_admissions', true),
      el: get('el', 'elective_admissions', false),
      dis: get('dis', 'discharges', false),
      occ: get('occ', 'occupied_beds', false),
      nctr: get('nctr', 'nctr', false),
    };
    if (Number.isFinite(row.occ) && Number.isFinite(row.nctr) && row.nctr > row.occ)
      note(`Line ${n}: nctr (${row.nctr}) is more than occupied_beds (${row.occ}).`);
    rows.push(row);
  }
  if (errors.length) throw new CsvError('Some rows could not be read. Fix them and try again:', errors);
  rows.sort((a, b) => a.d.getTime() - b.d.getTime());
  if (rows.length < MIN_ROWS)
    throw new CsvError(
      `Found ${rows.length} days; at least ${MIN_ROWS} are needed so every weekday appears 4 times.`,
    );
  const perDow = Array.from({ length: 7 }, () => 0);
  for (const r of rows) perDow[dowIndex(r.d)]!++;
  if (perDow.some((k) => k < 2))
    throw new CsvError('Each day of the week needs at least two rows. Check for gaps in the dates.');
  return { rows, has: { el: c.el >= 0, dis: c.dis >= 0, occ: c.occ >= 0, nctr: c.nctr >= 0 } };
}
