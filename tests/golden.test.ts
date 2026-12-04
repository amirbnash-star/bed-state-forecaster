import { describe, expect, it } from 'vitest';
import { ACTION_TYPES, DEFAULT_PARAMS, defaultParams } from '../src/engine/params';
import { runOnce, simulate } from '../src/engine/sim';
import type { Action, Params } from '../src/engine/types';
import { loadPrototypeEngine } from './prototype';

const proto = loadPrototypeEngine();
const start = new Date(2026, 10, 18); // Wed 18 Nov 2026, local midnight

const act = (type: Action['type'], s: number, days: number, value: number, off = false): Action => ({
  id: 0,
  type,
  start: s,
  days,
  value,
  off,
});

const SCENARIOS: { name: string; p: Params; actions: Action[] }[] = [
  { name: 'defaults, no actions', p: defaultParams(), actions: [] },
  {
    name: 'example scenario',
    p: defaultParams(),
    actions: [
      act('push', 1, 3, 8),
      act('escalation', 3, 4, 12),
      act('nctr', 1, 14, 3),
      act('surge', 4, 10, 6),
    ],
  },
  {
    name: 'every lever',
    p: { ...defaultParams(), escalationOpen: 10, waitingNow: 25 },
    actions: [
      act('escalation', 2, 5, 20),
      act('push', 1, 7, 12),
      act('nctr', 3, 10, 6),
      act('vw', 1, 14, 5),
      act('parity', 1, 14, 90),
      act('defer', 1, 7, 50),
      act('avoid', 4, 6, 10),
      act('surge', 1, 14, 15),
      act('closure', 5, 3, 30),
      act('escalation', 1, 14, 99, true),
    ],
  },
  {
    name: 'small hospital (Knuth Poisson path)',
    p: {
      ...defaultParams(),
      coreBeds: 120,
      occupied: 110,
      nctrNow: 15,
      waitingNow: 2,
      emergMean: 18,
      electiveWeekday: 4,
    },
    actions: [act('closure', 2, 4, 8), act('vw', 1, 7, 2)],
  },
];

describe('TypeScript engine matches the prototype exactly', () => {
  it('keeps DEFAULT_PARAMS and ACTION_TYPES identical', () => {
    expect({ ...DEFAULT_PARAMS }).toEqual(proto.DEFAULT_PARAMS);
    expect(ACTION_TYPES).toEqual(proto.ACTION_TYPES);
  });

  for (const sc of SCENARIOS) {
    for (const seed of [20261118, 1, 987654321]) {
      it(`${sc.name}, seed ${seed}`, () => {
        const opts = { horizon: 28, runs: 60, seed, startDate: start };
        const ours = simulate(sc.p, sc.actions, opts);
        const theirs = proto.simulate(structuredClone(sc.p), structuredClone(sc.actions), opts);
        expect(ours).toStrictEqual(theirs);
      });
    }
  }

  it('single runs match night by night, including admission counts used by calibration', () => {
    const p = { ...defaultParams(), coreBeds: 640 };
    expect(runOnce(p, [], 56, start, 0, 99)).toStrictEqual(
      proto.runOnce(structuredClone(p), [], 56, start, 0, 99),
    );
  });
});
