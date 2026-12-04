import { DEFAULT_SEED, defaultParams } from '../engine/params';
import { dowIndex } from '../engine/sim';
import type { ActionType } from '../engine/types';
import { nightDate } from '../lib/format';
import { DEFAULT_SITE } from './store';
import type { ScenarioData } from './schema';

export interface Preset {
  id: string;
  name: string;
  description: string;
  build: (today: Date) => ScenarioData;
}

/** First night (1..7) that falls on the given weekday, Mon = 0. */
function firstNight(today: Date, dow: number): number {
  for (let d = 1; d <= 7; d++) if (dowIndex(nightDate(today, d)) === dow) return d;
  return 1;
}

const a = (type: ActionType, start: number, days: number, value: number) => ({
  type,
  start,
  days,
  value,
  off: false,
});

export const PRESETS: Preset[] = [
  {
    id: 'winter-weekend',
    name: 'Winter weekend crunch',
    description:
      'High occupancy going into a weekend with low weekend discharges. Escalation beds, a discharge push and seven-day discharging.',
    build: (today) => {
      const fri = firstNight(today, 4);
      const thu = Math.max(1, fri - 1);
      return {
        params: { ...defaultParams(), occupied: 612, nctrNow: 92, waitingNow: 14 },
        site: DEFAULT_SITE,
        horizon: 14,
        runs: 500,
        seed: DEFAULT_SEED,
        actions: [
          a('push', thu, fri - thu + 1, 10),
          a('escalation', fri, 4, 12),
          a('parity', fri + 1, 2, 85),
          a('nctr', 1, 14, 4),
          a('surge', fri, 10, 6),
          a('closure', fri + 1, 3, 10),
        ],
      };
    },
  },
  {
    id: 'flu-surge',
    name: 'Flu surge',
    description:
      'Three weeks of respiratory demand 20% above normal with a bay closed for infection control. Escalation, admission avoidance and deferred electives.',
    build: () => ({
      params: { ...defaultParams(), occupied: 600, nctrNow: 80, waitingNow: 10 },
      site: DEFAULT_SITE,
      horizon: 21,
      runs: 500,
      seed: DEFAULT_SEED,
      actions: [
        a('escalation', 4, 18, 24),
        a('avoid', 1, 21, 8),
        a('defer', 3, 14, 50),
        a('surge', 2, 20, 20),
        a('closure', 3, 7, 14),
      ],
    }),
  },
  {
    id: 'discharge-recovery',
    name: 'Discharge-led recovery',
    description:
      'A full hospital with many patients who no longer need to be there. Recovery comes from discharge, not extra beds.',
    build: () => ({
      params: { ...defaultParams(), occupied: 618, nctrNow: 118, waitingNow: 22 },
      site: DEFAULT_SITE,
      horizon: 14,
      runs: 500,
      seed: DEFAULT_SEED,
      actions: [a('nctr', 1, 14, 8), a('push', 1, 14, 10), a('parity', 1, 14, 90), a('vw', 1, 14, 4)],
    }),
  },
];
