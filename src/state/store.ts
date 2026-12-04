import { ACTION_TYPES, DEFAULT_SEED, defaultParams } from '../engine/params';
import { dowIndex } from '../engine/sim';
import type { Action, ActionType, Params } from '../engine/types';
import { isoDate, nightDate } from '../lib/format';
import { MAX_START_NIGHT, ParamsSchema, ScenarioSchema, type ScenarioData } from './schema';

export const DEFAULT_SITE = 'Demo General Hospital';

export interface Calibrated {
  n: number;
  from: string;
  to: string;
}

export interface AppState {
  params: Params;
  site: string;
  horizon: 7 | 14 | 21 | 28;
  runs: 200 | 500 | 1000;
  seed: number;
  actions: Action[];
  calibrated: Calibrated | null;
}

let uid = 1;
export const nextId = (): number => uid++;

export function mkAction(type: ActionType, start: number, days: number, value?: number): Action {
  return { id: nextId(), type, start, days, value: value ?? ACTION_TYPES[type].def, off: false };
}

/** The prototype's example: a push before Friday, escalation beds over the weekend, NCTR clearing and a surge. */
export function exampleActions(today: Date): Action[] {
  let fri = 1;
  for (let d = 1; d <= 7; d++)
    if (dowIndex(nightDate(today, d)) === 4) {
      fri = d;
      break;
    }
  const pushStart = Math.max(1, fri - 1);
  return [
    mkAction('push', pushStart, fri - pushStart + 1, 8),
    mkAction('escalation', fri, 4, 12),
    mkAction('nctr', 1, 14, 3),
    mkAction('surge', fri + 1, 10, 6),
  ];
}

export function initialState(today: Date): AppState {
  return {
    params: defaultParams(),
    site: DEFAULT_SITE,
    horizon: 14,
    runs: 500,
    seed: DEFAULT_SEED,
    actions: exampleActions(today),
    calibrated: null,
  };
}

export type Msg =
  | { t: 'param'; key: Exclude<keyof Params, 'dow'>; value: number }
  | { t: 'dow'; index: number; value: number }
  | { t: 'params'; params: Params; calibrated: Calibrated | null }
  | { t: 'site'; site: string }
  | { t: 'horizon'; horizon: AppState['horizon'] }
  | { t: 'runs'; runs: AppState['runs'] }
  | { t: 'seed'; seed: number }
  | { t: 'addAction'; type: ActionType }
  | { t: 'updateAction'; id: number; patch: Partial<Omit<Action, 'id' | 'type'>> }
  | { t: 'removeAction'; id: number }
  | { t: 'resetScenario'; today: Date }
  | { t: 'resetParams' }
  | { t: 'load'; data: ScenarioData };

export function reducer(s: AppState, m: Msg): AppState {
  switch (m.t) {
    case 'param':
      return { ...s, params: { ...s.params, [m.key]: Math.max(0, m.value) } };
    case 'dow': {
      const dow = s.params.dow.slice();
      dow[m.index] = Math.max(0, m.value);
      return { ...s, params: { ...s.params, dow } };
    }
    case 'params':
      return { ...s, params: m.params, calibrated: m.calibrated };
    case 'site':
      return { ...s, site: m.site };
    case 'horizon':
      return { ...s, horizon: m.horizon };
    case 'runs':
      return { ...s, runs: m.runs };
    case 'seed':
      return { ...s, seed: m.seed >>> 0 };
    case 'addAction':
      return { ...s, actions: [...s.actions, mkAction(m.type, 1, Math.min(s.horizon, 7))] };
    case 'updateAction':
      return { ...s, actions: s.actions.map((a) => (a.id === m.id ? { ...a, ...m.patch } : a)) };
    case 'removeAction':
      return { ...s, actions: s.actions.filter((a) => a.id !== m.id) };
    case 'resetScenario':
      return { ...initialState(m.today), site: s.site, runs: s.runs };
    case 'resetParams': {
      const p = s.params;
      return {
        ...s,
        params: {
          ...defaultParams(),
          coreBeds: p.coreBeds,
          escalationOpen: p.escalationOpen,
          occupied: p.occupied,
          nctrNow: p.nctrNow,
          waitingNow: p.waitingNow,
        },
        seed: DEFAULT_SEED,
        calibrated: null,
      };
    }
    case 'load':
      return {
        ...s,
        params: { ...m.data.params, dow: m.data.params.dow.slice() },
        site: m.data.site || DEFAULT_SITE,
        horizon: m.data.horizon,
        runs: m.data.runs,
        seed: m.data.seed,
        actions: m.data.actions.map((a) => ({ ...a, id: nextId() })),
        calibrated: null,
      };
  }
}

export function toScenarioData(s: AppState): ScenarioData {
  return {
    params: s.params,
    site: s.site,
    horizon: s.horizon,
    runs: s.runs,
    seed: s.seed,
    actions: s.actions.map(({ type, start, days, value, off }) => ({ type, start, days, value, off })),
  };
}

// ---------- shared links made on another day ----------
export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

/** Whole days from `fromIso` (YYYY-MM-DD) to `today`, DST-safe. */
export function daysSince(fromIso: string, today: Date): number {
  const [y, m, d] = fromIso.split('-').map(Number) as [number, number, number];
  return Math.round(
    (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(y, m - 1, d)) / 86400000,
  );
}

/**
 * Action nights count from the day a link was made. Move them so each action keeps its calendar
 * dates when opened `shift` days later; drop actions that have already finished.
 */
export function rebaseActions<T extends { start: number; days: number }>(
  actions: readonly T[],
  shift: number,
): { actions: T[]; dropped: number } {
  const out: T[] = [];
  for (const a of actions) {
    const start = a.start - shift;
    const end = start + a.days - 1;
    if (end < 1 || start > MAX_START_NIGHT) continue;
    out.push({ ...a, start: Math.max(1, start), days: end - Math.max(1, start) + 1 });
  }
  return { actions: out, dropped: actions.length - out.length };
}

// ---------- local persistence (this browser only) ----------
export const STORE_KEY = 'bedstate.v1';

export function saveLocal(s: AppState, today: Date): void {
  try {
    localStorage.setItem(
      STORE_KEY,
      JSON.stringify({ day: isoDate(today), ...toScenarioData(s), calibrated: s.calibrated }),
    );
  } catch {
    /* storage unavailable */
  }
}

/** Restores saved settings. Actions are kept only if saved today, as night numbers are relative to today. */
export function loadLocal(today: Date): AppState {
  const s = initialState(today);
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return s;
    const r = raw as Record<string, unknown>;
    const full = ScenarioSchema.safeParse(r);
    if (full.success) {
      const loaded = reducer(s, { t: 'load', data: full.data });
      const cal = r.calibrated as Calibrated | null | undefined;
      return {
        ...loaded,
        actions: r.day === isoDate(today) ? loaded.actions : s.actions,
        calibrated:
          cal && typeof cal.n === 'number' && typeof cal.from === 'string' && typeof cal.to === 'string'
            ? { n: cal.n, from: cal.from.slice(0, 10), to: cal.to.slice(0, 10) }
            : null,
      };
    }
    const p = ParamsSchema.safeParse(r.params);
    if (p.success) return { ...s, params: p.data };
  } catch {
    /* ignore corrupt storage */
  }
  return s;
}
