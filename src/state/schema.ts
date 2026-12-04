// Validation for anything that comes from outside the running app: shared links and saved state.
import * as z from 'zod/mini';
import { ACTION_KEYS, ACTION_TYPES } from '../engine/params';
import type { Action, Params } from '../engine/types';
import { DOW_BOUNDS, PARAM_BOUNDS } from './bounds';

// zod/mini: same checks as full zod, much smaller bundle. z.number() already rejects NaN and ±Infinity.
const num = (min: number, max: number) => z.number().check(z.gte(min), z.lte(max));
const int = (min: number, max: number) => z.int().check(z.gte(min), z.lte(max));
const b = (k: keyof typeof PARAM_BOUNDS) => num(...PARAM_BOUNDS[k]);

export const ParamsSchema = z.object({
  coreBeds: b('coreBeds'),
  escalationOpen: b('escalationOpen'),
  occupied: b('occupied'),
  nctrNow: b('nctrNow'),
  waitingNow: b('waitingNow'),
  emergMean: b('emergMean'),
  dow: z.array(num(...DOW_BOUNDS)).check(z.length(7)),
  electiveWeekday: b('electiveWeekday'),
  electiveWeekend: b('electiveWeekend'),
  losEmerg: b('losEmerg'),
  losElective: b('losElective'),
  losCV: b('losCV'),
  complexEmerg: b('complexEmerg'),
  complexElective: b('complexElective'),
  dischargeWeekday: b('dischargeWeekday'),
  dischargeSat: b('dischargeSat'),
  dischargeSun: b('dischargeSun'),
  nctrRateWeekday: b('nctrRateWeekday'),
  nctrRateWeekend: b('nctrRateWeekend'),
  edAttrition: b('edAttrition'),
  demandCV: b('demandCV'),
}) satisfies z.ZodMiniType<Params>;

export const MAX_ACTIONS = 30;
export const MAX_START_NIGHT = 56;

export const ActionSchema = z
  .object({
    type: z.enum(ACTION_KEYS as [Action['type'], ...Action['type'][]]),
    start: int(1, MAX_START_NIGHT),
    days: int(1, 28),
    value: z.number(),
    off: z.boolean(),
  })
  .check(
    z.refine((a) => a.value >= ACTION_TYPES[a.type].min && a.value <= ACTION_TYPES[a.type].max, {
      message: 'Action value out of range',
    }),
  );

export const HORIZONS = [7, 14, 21, 28] as const;
export const RUN_OPTIONS = [200, 500, 1000] as const;

export const ScenarioSchema = z.object({
  params: ParamsSchema,
  site: z.string().check(z.maxLength(60)),
  horizon: z.union([z.literal(7), z.literal(14), z.literal(21), z.literal(28)]),
  runs: z.union([z.literal(200), z.literal(500), z.literal(1000)]),
  seed: int(0, 0xffffffff),
  actions: z.array(ActionSchema).check(z.maxLength(MAX_ACTIONS)),
});

export type ScenarioData = z.infer<typeof ScenarioSchema>;

/** A shared link also records the day it was made, because action nights count from "today". */
export const SharePayloadSchema = z.extend(ScenarioSchema, {
  anchor: z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/)),
});
export type SharePayload = z.infer<typeof SharePayloadSchema>;
