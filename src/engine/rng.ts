export type Rng = () => number;

/** mulberry32 PRNG (T. Ettinger, public domain). Returns floats in [0, 1). */
export function mulberry32(seed: number): Rng {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Integer hash so every (run, day, process) gets its own stream. This gives common random
 * numbers across scenarios: the same patients and arrivals are seen with and without actions.
 */
export function seedFor(base: number, run: number, day: number, stream: number): number {
  let h =
    base ^
    Math.imul(run + 1, 0x9e3779b1) ^
    Math.imul(day + 7, 0x85ebca77) ^
    Math.imul(stream + 13, 0xc2b2ae3d);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Standard normal via Box–Muller (cosine branch only). */
export function normal(rng: Rng): number {
  let u = 0;
  while (u === 0) u = rng();
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Poisson draw: normal approximation (using the supplied z) when lam >= 30, Knuth's method below. */
export function poissonFromZ(lam: number, z: number, rng: Rng): number {
  if (lam <= 0) return 0;
  if (lam >= 30) return Math.max(0, Math.round(lam + Math.sqrt(lam) * z));
  const L = Math.exp(-lam);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng();
  } while (p > L);
  return k - 1;
}

/** Round x up or down at random so the expected value is x. */
export function stochRound(x: number, rng: Rng): number {
  const f = Math.floor(x);
  return f + (rng() < x - f ? 1 : 0);
}
