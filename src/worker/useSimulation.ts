import { useEffect, useRef, useState } from 'react';
import {
  assemble,
  jobsFor,
  nightWithNoBeds,
  type Job,
  type JobOutput,
  type ScenarioInput,
  type ScenarioResult,
} from '../engine/scenario';
import { fmtDate, nightDate } from '../lib/format';
import type { WorkerRequest, WorkerResponse } from './sim.worker';
import SimWorker from './sim.worker?worker';

export const DEBOUNCE_MS = 150;

/** Leave one core for the page; more than four workers gives little for these job sizes. */
export const POOL_SIZE = Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1));

export interface SimulationState {
  result: ScenarioResult | null;
  /** The inputs that produced `result` (they lag the live inputs while a recompute is pending). */
  input: ScenarioInput | null;
  busy: boolean;
  error: string | null;
}

interface Published {
  /** Last good result and the inputs that produced it: always a matching pair. */
  result: ScenarioResult | null;
  input: ScenarioInput | null;
  /** Inputs of the last request answered, successfully or with an error. */
  answered: ScenarioInput | null;
  error: string | null;
}

interface Batch {
  gen: number;
  input: ScenarioInput;
  queue: Job[];
  outs: JobOutput[];
  t0: number;
  msBase: number;
  headline: boolean;
  failed: boolean;
}

/**
 * Runs the forecast on a small pool of Web Workers so the page never freezes.
 * - Input changes are debounced; work still running for older inputs is cancelled (its worker is
 *   replaced), so dragging a slider never queues up stale simulations.
 * - The no-action and with-action forecasts run in parallel and are shown as soon as both are done;
 *   the per-action impacts fill in afterwards.
 */
export function useSimulation(input: ScenarioInput): SimulationState {
  const pool = useRef<{ start: (b: Batch) => void } | null>(null);
  const batch = useRef<Batch | null>(null);
  const seq = useRef(0);
  const genSeq = useRef(0);
  const [pub, setPub] = useState<Published>({
    result: null,
    input: null,
    answered: null,
    error: null,
  });

  useEffect(() => {
    const running: (number | null)[] = Array.from({ length: POOL_SIZE }, () => null);
    const workers: Worker[] = [];
    const jobGen = new Map<number, number>();

    const pump = () => {
      const b = batch.current;
      if (!b || b.failed) return;
      for (let i = 0; i < workers.length && b.queue.length; i++) {
        if (running[i] != null) continue;
        const job = b.queue.shift()!;
        const id = ++seq.current;
        jobGen.set(id, b.gen);
        running[i] = id;
        workers[i]!.postMessage({ id, input: b.input, job } satisfies WorkerRequest);
      }
    };

    const onMessage = (i: number) => (ev: MessageEvent<WorkerResponse>) => {
      const msg = ev.data;
      running[i] = null;
      const gen = jobGen.get(msg.id);
      jobGen.delete(msg.id);
      const b = batch.current;
      if (!b || gen !== b.gen) return pump(); // stale
      if (!msg.ok) {
        b.failed = true;
        setPub((s) => ({ ...s, answered: b.input, error: msg.error }));
        return;
      }
      b.outs.push(msg.out);
      if (msg.out.kind === 'base') b.msBase = msg.ms;
      const r = assemble(b.input, b.outs, performance.now() - b.t0, b.msBase);
      if (r && (!b.headline || !r.impactsPending)) {
        b.headline = true;
        setPub({ result: r, input: b.input, answered: b.input, error: null });
      }
      pump();
    };

    const spawn = (i: number) => {
      const w = new SimWorker();
      w.onmessage = onMessage(i);
      workers[i] = w;
    };
    for (let i = 0; i < POOL_SIZE; i++) spawn(i);

    pool.current = {
      start: (b: Batch) => {
        for (let i = 0; i < workers.length; i++) {
          if (running[i] != null) {
            workers[i]!.terminate(); // cancel stale work
            spawn(i);
            running[i] = null;
          }
        }
        batch.current = b;
        pump();
      },
    };

    return () => {
      workers.forEach((w) => w.terminate());
      pool.current = null;
      batch.current = null;
    };
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      const night = nightWithNoBeds(input);
      if (night != null) {
        // Refuse rather than simulate: occupancy is undefined with no open beds.
        pool.current?.start({ ...emptyBatch(input), gen: ++genSeq.current, failed: true });
        setPub((s) => ({
          ...s,
          answered: input,
          error: `Closures leave no open beds on the night of ${fmtDate(nightDate(input.startDate, night))}. Reduce the closure or open more beds.`,
        }));
        return;
      }
      pool.current?.start({
        gen: ++genSeq.current,
        input,
        queue: jobsFor(input),
        outs: [],
        t0: performance.now(),
        msBase: 0,
        headline: false,
        failed: false,
      });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [input]);

  return { result: pub.result, input: pub.input, busy: pub.answered !== input, error: pub.error };
}

function emptyBatch(input: ScenarioInput): Batch {
  return { gen: 0, input, queue: [], outs: [], t0: 0, msBase: 0, headline: false, failed: false };
}
