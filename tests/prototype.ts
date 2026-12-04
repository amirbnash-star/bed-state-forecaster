// Loads the simulation engine straight out of bed-state-prototype.html so tests can compare
// the TypeScript port against the original, bit for bit.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { NightState, Params, SimOptions, SimResult } from '../src/engine/types';

type ActionLike = { type: string; start: number; days: number; value: number; off: boolean };

export interface PrototypeEngine {
  simulate: (p: Params, actions: ActionLike[], opts: SimOptions) => SimResult;
  runOnce: (
    p: Params,
    actions: ActionLike[],
    H: number,
    start: Date,
    run: number,
    seed: number,
  ) => NightState[];
  DEFAULT_PARAMS: Params;
  ACTION_TYPES: Record<string, unknown>;
}

const PROTOTYPE_PATH = fileURLToPath(new URL('../reference/bed-state-prototype.html', import.meta.url));

export function loadPrototypeEngine(): PrototypeEngine {
  const html = readFileSync(PROTOTYPE_PATH, 'utf8');
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!m?.[1]) throw new Error('Engine script not found in prototype');
  const mod: { exports: Partial<PrototypeEngine> } = { exports: {} };
  // The prototype engine is a pure script with `module.exports` at the end.
  new Function('module', m[1])(mod);
  return mod.exports as PrototypeEngine;
}
