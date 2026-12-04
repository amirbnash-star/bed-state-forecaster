import { ACTION_TYPES } from '../engine/params';
import type { ScenarioResult } from '../engine/scenario';
import type { Action, Params } from '../engine/types';
import { fmt0, fmt1, fmtDate, fmtDm, nightDate, pctTxt } from './format';

export function describeWhen(a: Action, today: Date, horizon: number): string {
  const end = a.start + a.days - 1;
  return a.days === 1
    ? fmtDm(nightDate(today, a.start))
    : `${fmtDm(nightDate(today, a.start))} – ${fmtDm(nightDate(today, Math.min(end, horizon)))}`;
}

export function actValueTxt(a: Pick<Action, 'type' | 'value'>): string {
  const t = ACTION_TYPES[a.type];
  return t.unit.startsWith('%') ? `${a.value}${t.unit}` : `${a.value} ${t.unit}`;
}

export const shortLabel = (a: Pick<Action, 'type'>): string =>
  ACTION_TYPES[a.type].label.replace(/\s*\(.*\)$/, '').toLowerCase();

export interface ImpactRow {
  action: Action;
  saved: number;
  nights: number;
  occ: number;
  lost: number;
}

/** Each action alone vs pressures only, sorted by ED patient-nights avoided. */
export function impactRows(res: ScenarioResult): ImpactRow[] {
  const b = res.baseI.summary;
  return res.impacts
    .map(({ action, result: r }) => ({
      action,
      saved: b.waitBedDays - r.summary.waitBedDays,
      nights: b.nightsNoBed - r.summary.nightsNoBed,
      occ: b.meanOcc - r.summary.meanOcc,
      lost: r.summary.cancelled + r.summary.deferred - (b.cancelled + b.deferred),
    }))
    .sort((x, y) => y.saved - x.saved);
}

export interface BriefInput {
  res: ScenarioResult;
  params: Params;
  site: string;
  horizon: number;
  runs: number;
  today: Date;
}

/** Plain-text bed meeting brief, same wording as the prototype. */
export function buildBrief({ res, params: p, site, horizon: H, runs, today }: BriefInput): string {
  const a = res.withA.summary;
  const b = res.base.summary;
  const first = fmtDate(nightDate(today, 1));
  const lastD = fmtDate(nightDate(today, H));
  const open = p.coreBeds + p.escalationOpen;
  const occNow = open ? p.occupied / open : 0;
  const when = (x: Action) => describeWhen(x, today, H);
  const lines: string[] = [];
  lines.push(`${site} · G&A bed state forecast, ${first} to ${lastD} (${H} nights, ${runs} simulations)`);
  lines.push(
    `Now: ${fmt0(p.occupied)} patients in ${fmt0(open)} open beds (${pctTxt(occNow)}), ${fmt0(p.nctrNow)} with no criteria to reside, ${fmt0(p.waitingNow)} waiting in ED.`,
  );
  if (res.pressures.length)
    lines.push(
      'Pressures assumed: ' +
        res.pressures.map((x) => `${shortLabel(x)} (${actValueTxt(x)}, ${when(x)})`).join('; ') +
        '.',
    );
  lines.push(
    `No action: ${fmt1(b.nightsNoBed)} nights expected with no free bed, ${fmt0(b.waitBedDays)} patient-nights waiting in ED, average occupancy ${pctTxt(b.meanOcc)}.`,
  );
  if (res.acts.length) {
    lines.push(
      `With ${res.acts.length} action${res.acts.length > 1 ? 's' : ''}: ${fmt1(a.nightsNoBed)} nights, ${fmt0(a.waitBedDays)} patient-nights, average occupancy ${pctTxt(a.meanOcc)}.`,
    );
    lines.push(
      'Actions: ' + res.acts.map((x) => `${shortLabel(x)} (${actValueTxt(x)}, ${when(x)})`).join('; ') + '.',
    );
    const top = res.impactsPending ? undefined : impactRows(res)[0];
    if (top && top.saved > 0.5)
      lines.push(
        `Biggest single lever: ${shortLabel(top.action)}, about ${fmt0(top.saved)} fewer patient-nights waiting in ED on its own.`,
      );
  } else lines.push('No actions switched on.');
  const risky = res.withA.days.filter((d) => d.pNoBed >= 0.3).map((d) => fmtDate(d.date));
  if (risky.length) lines.push(`Nights still at 30% or higher risk of no free bed: ${risky.join(', ')}.`);
  lines.push('Model forecast from a simulation; check against local intelligence before acting.');
  lines.push('Independent demo tool using synthetic data. Not for operational or clinical decisions.');
  return lines.join('\n');
}
