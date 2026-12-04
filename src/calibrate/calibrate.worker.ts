/// <reference lib="webworker" />
import type { Params } from '../engine/types';
import { calibrate, type CalibrationResult } from './calibrate';
import { CsvError } from './csv';

export interface CalibrateRequest {
  text: string;
  params: Params;
  today: Date;
}
export type CalibrateResponse =
  { ok: true; result: CalibrationResult } | { ok: false; error: string; details: string[] };

self.onmessage = (ev: MessageEvent<CalibrateRequest>) => {
  const { text, params, today } = ev.data;
  try {
    self.postMessage({ ok: true, result: calibrate(text, params, today) } satisfies CalibrateResponse);
  } catch (err) {
    const msg: CalibrateResponse =
      err instanceof CsvError
        ? { ok: false, error: err.message, details: err.details }
        : { ok: false, error: 'Calibration failed unexpectedly.', details: [] };
    self.postMessage(msg);
  }
};
