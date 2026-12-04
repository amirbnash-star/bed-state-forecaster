/// <reference lib="webworker" />
import { runJob, type Job, type JobOutput, type ScenarioInput } from '../engine/scenario';

export interface WorkerRequest {
  id: number;
  input: ScenarioInput;
  job: Job;
}
export type WorkerResponse =
  { id: number; ok: true; out: JobOutput; ms: number } | { id: number; ok: false; error: string };

self.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const { id, input, job } = ev.data;
  try {
    const t0 = performance.now();
    const out = runJob(input, job);
    self.postMessage({ id, ok: true, out, ms: performance.now() - t0 } satisfies WorkerResponse);
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    } satisfies WorkerResponse);
  }
};
