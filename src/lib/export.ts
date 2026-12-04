import type { SimResult } from '../engine/types';
import { isoDate } from './format';
import { opelOcc } from './opel';

const r1 = (x: number) => (Math.round(x * 10) / 10).toString();
const r3 = (x: number) => (Math.round(x * 1000) / 1000).toString();

/** Night table as CSV. Every cell is a number or an ISO date, so nothing can be read as a spreadsheet formula. */
export function nightTableCsv(withA: SimResult, base: SimResult): string {
  const head = [
    'night',
    'scenario',
    'open_beds',
    'needing_bed_p10',
    'needing_bed_p50',
    'needing_bed_p90',
    'inpatients_p50',
    'occupancy_p50',
    'nctr_p50',
    'waiting_ed_p50',
    'waiting_ed_p90',
    'waiting_ed_mean',
    'p_no_free_bed',
    'electives_cancelled',
    'electives_deferred',
    'admissions',
    'opel_occupancy_points',
  ];
  const rows: string[] = [head.join(',')];
  for (const [name, r] of [
    ['no_action', base],
    ['with_actions', withA],
  ] as const) {
    for (const d of r.days) {
      rows.push(
        [
          isoDate(d.date),
          name,
          d.cap,
          r1(d.demand.p10),
          r1(d.demand.p50),
          r1(d.demand.p90),
          r1(d.inpatients.p50),
          r3(d.occ.p50),
          r1(d.nctr.p50),
          r1(d.waiting.p50),
          r1(d.waiting.p90),
          r1(d.waiting.mean),
          r3(d.pNoBed),
          r1(d.cancelled),
          r1(d.deferred),
          r1(d.admitted),
          opelOcc(d.occ.p50),
        ].join(','),
      );
    }
  }
  return rows.join('\n') + '\n';
}

/** Save text as a file in the browser. Nothing is uploaded. */
export function downloadText(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
