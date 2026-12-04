export type ActionType =
  'escalation' | 'push' | 'nctr' | 'vw' | 'parity' | 'defer' | 'avoid' | 'surge' | 'closure';

export type ActionKind = 'action' | 'pressure';

export interface ActionTypeDef {
  kind: ActionKind;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  def: number;
  blurb: string;
}

/** An action or pressure placed on the timeline. `start` is the 1-based night it begins. */
export interface Action {
  id: number;
  type: ActionType;
  start: number;
  days: number;
  value: number;
  off: boolean;
}

export interface Params {
  coreBeds: number;
  escalationOpen: number;
  occupied: number;
  nctrNow: number;
  waitingNow: number;
  emergMean: number;
  /** Mon..Sun multipliers on emergency demand. */
  dow: number[];
  electiveWeekday: number;
  electiveWeekend: number;
  losEmerg: number;
  losElective: number;
  losCV: number;
  complexEmerg: number;
  complexElective: number;
  dischargeWeekday: number;
  dischargeSat: number;
  dischargeSun: number;
  nctrRateWeekday: number;
  nctrRateWeekend: number;
  edAttrition: number;
  demandCV: number;
}

export interface Levers {
  esc: number;
  closed: number;
  push: number;
  nctr: number;
  vw: number;
  parity: number;
  electMult: number;
  emergMult: number;
}

/** One night of one simulation run. */
export interface NightState {
  inpatients: number;
  nctr: number;
  waiting: number;
  cap: number;
  cancelled: number;
  deferred: number;
  discharged: number;
  admitted: number;
  admittedE: number;
  admittedEl: number;
}

export interface SimOptions {
  horizon: number;
  runs: number;
  seed: number;
  startDate: Date;
}

export interface Quantiles {
  p10: number;
  p50: number;
  p90: number;
}

export interface DaySummary {
  date: Date;
  cap: number;
  demand: Quantiles;
  inpatients: Quantiles;
  waiting: { p50: number; p90: number; mean: number };
  nctr: { p50: number };
  occ: { p50: number };
  pNoBed: number;
  pOver98: number;
  cancelled: number;
  deferred: number;
  admitted: number;
}

export interface RunSummary {
  pAnyNoBed: number;
  nightsNoBed: number;
  meanOcc: number;
  waitBedDays: number;
  peakOcc: number;
  daysOver92: number;
  cancelled: number;
  deferred: number;
}

export interface SimResult {
  days: DaySummary[];
  summary: RunSummary;
}
