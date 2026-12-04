import type { ActionType, ActionTypeDef, Params } from './types';

// Values copied from bed-state-prototype.html. Do not change without updating the golden test.
export const ACTION_TYPES: Record<ActionType, ActionTypeDef> = {
  escalation: {
    kind: 'action',
    label: 'Open escalation beds',
    unit: 'beds',
    min: 1,
    max: 60,
    step: 1,
    def: 12,
    blurb: 'Adds staffed beds to the open bed base for the period.',
  },
  push: {
    kind: 'action',
    label: 'Criteria-led discharge push',
    unit: 'extra discharges/day',
    min: 1,
    max: 30,
    step: 1,
    def: 8,
    blurb: 'Brings forward discharge for patients due to be ready within about a day.',
  },
  nctr: {
    kind: 'action',
    label: 'Clear no-criteria-to-reside',
    unit: 'extra discharges/day',
    min: 1,
    max: 20,
    step: 1,
    def: 4,
    blurb: 'Discharge to assess, step-down or care-home beds for medically fit patients.',
  },
  vw: {
    kind: 'action',
    label: 'Virtual ward step-down',
    unit: 'patients/day',
    min: 1,
    max: 20,
    step: 1,
    def: 3,
    blurb: 'Moves patients with 2+ days of care left to hospital at home.',
  },
  parity: {
    kind: 'action',
    label: 'Seven-day discharging',
    unit: '% of weekday rate',
    min: 50,
    max: 100,
    step: 5,
    def: 85,
    blurb: 'Raises weekend discharges toward the weekday rate.',
  },
  defer: {
    kind: 'action',
    label: 'Defer elective inpatients',
    unit: '% of list',
    min: 5,
    max: 100,
    step: 5,
    def: 30,
    blurb: 'Postpones planned inpatient admissions beyond the forecast window.',
  },
  avoid: {
    kind: 'action',
    label: 'Admission avoidance (SDEC/UCR)',
    unit: '% fewer emergency admissions',
    min: 1,
    max: 20,
    step: 1,
    def: 5,
    blurb: 'Same day emergency care and urgent community response treat patients without a bed.',
  },
  surge: {
    kind: 'pressure',
    label: 'Demand surge (flu, norovirus)',
    unit: '% more emergency admissions',
    min: 1,
    max: 30,
    step: 1,
    def: 8,
    blurb: 'Seasonal respiratory or outbreak demand above the usual pattern.',
  },
  closure: {
    kind: 'pressure',
    label: 'Ward or bay closure',
    unit: 'beds closed',
    min: 1,
    max: 60,
    step: 1,
    def: 14,
    blurb: 'Beds lost to infection control, estates or staffing.',
  },
};

export const ACTION_KEYS = Object.keys(ACTION_TYPES) as ActionType[];

export const DEFAULT_PARAMS: Readonly<Params> = Object.freeze({
  coreBeds: 620, // core G&A beds open overnight
  escalationOpen: 0, // escalation beds already open now
  occupied: 606, // patients in beds now
  nctrNow: 84, // of whom no criteria to reside
  waitingNow: 9, // decision-to-admit patients waiting in ED
  emergMean: 94, // emergency admissions per day (mean over week)
  dow: [1.1, 1.03, 1.01, 1.0, 1.0, 0.92, 0.94], // Mon..Sun multipliers
  electiveWeekday: 19, // elective inpatient admissions per weekday
  electiveWeekend: 2,
  losEmerg: 4.2, // mean days from admission to medically ready (emergency)
  losElective: 2.4,
  losCV: 1.1, // coefficient of variation of length of stay (lognormal)
  complexEmerg: 0.13, // share of emergency patients who need a supported discharge
  complexElective: 0.03,
  dischargeWeekday: 0.92, // share of ready, simple patients discharged that day
  dischargeSat: 0.6,
  dischargeSun: 0.45,
  nctrRateWeekday: 0.17, // daily chance an NCTR patient leaves
  nctrRateWeekend: 0.05,
  edAttrition: 0.1, // share of ED waiters who leave the queue per day
  demandCV: 0.05, // run-to-run uncertainty in demand level
});

export const DEFAULT_SEED = 20261118;

export function defaultParams(): Params {
  return { ...DEFAULT_PARAMS, dow: DEFAULT_PARAMS.dow.slice() };
}
