import { describe, expect, it } from 'vitest';
import { defaultParams } from '../src/engine/params';
import { runScenario } from '../src/engine/scenario';
import { ScenarioSchema } from '../src/state/schema';
import { PRESETS } from '../src/state/presets';
import { decodeScenario, encodeScenario, parseHash, shareUrl } from '../src/state/share';
import { initialState, toScenarioData } from '../src/state/store';

const today = new Date(2026, 10, 20);

async function rawToken(obj: unknown, version = 'v1'): Promise<string> {
  const cs = new CompressionStream('deflate-raw');
  const w = cs.writable.getWriter();
  void w.write(new TextEncoder().encode(JSON.stringify(obj))).then(() => w.close());
  const buf = new Uint8Array(await new Response(cs.readable).arrayBuffer());
  return `${version}.${Buffer.from(buf).toString('base64url')}`;
}

describe('shareable scenario links', () => {
  it('round-trips the full scenario through the URL hash', async () => {
    const data = toScenarioData({
      ...initialState(today),
      site: 'Riverside <b>"test"</b> & co',
      horizon: 21,
      runs: 1000,
      seed: 123456,
    });
    data.params.losEmerg = 4.123456;
    data.actions[1]!.off = true;
    const token = await encodeScenario(data, '2026-11-20');
    expect(token).toMatch(/^v1\.[A-Za-z0-9_-]+$/);
    const url = shareUrl('https://example.github.io/bed-state-forecaster/#/method', token);
    const { route, share } = parseHash(new URL(url).hash);
    expect(route).toBe('forecast');
    const back = await decodeScenario(share!);
    expect(back).toEqual({ ok: true, data: { ...data, anchor: '2026-11-20' } });
  });

  it('keeps links short', async () => {
    const token = await encodeScenario(toScenarioData(initialState(today)), '2026-11-20');
    expect(token.length).toBeLessThan(700);
  });

  it('rejects other versions, damaged tokens and junk', async () => {
    const good = await encodeScenario(toScenarioData(initialState(today)), '2026-11-20');
    expect(await decodeScenario(good.replace(/^v1/, 'v2'))).toMatchObject({
      ok: false,
      error: /different version/,
    });
    expect(await decodeScenario(good.slice(0, -12))).toMatchObject({ ok: false, error: /damaged/ });
    expect(await decodeScenario('v1.%%%')).toMatchObject({ ok: false });
    expect(await decodeScenario('nonsense')).toMatchObject({ ok: false });
    expect(await decodeScenario('v1.' + 'A'.repeat(9000))).toMatchObject({ ok: false, error: /too long/ });
  });

  it('validates the schema: out-of-range values, unknown actions and extra-long names are refused', async () => {
    const base = { ...toScenarioData(initialState(today)), anchor: '2026-11-20' };
    const bad = [
      { ...base, anchor: '20/11/2026' },
      { ...base, params: { ...base.params, coreBeds: -5 } },
      { ...base, params: { ...base.params, dow: [1, 1, 1] } },
      { ...base, horizon: 30 },
      { ...base, actions: [{ type: 'teleport', start: 1, days: 1, value: 1, off: false }] },
      { ...base, actions: [{ type: 'escalation', start: 1, days: 1, value: 999, off: false }] },
      { ...base, site: 'x'.repeat(61) },
      { ...base, params: { ...base.params, emergMean: '94' } },
    ];
    for (const b of bad) {
      expect(await decodeScenario(await rawToken(b))).toMatchObject({
        ok: false,
        error: /outside the allowed/,
      });
    }
  });

  it('rejects NaN, Infinity and non-integer nights', async () => {
    const { ScenarioSchema: S } = await import('../src/state/schema');
    const base = toScenarioData(initialState(today));
    for (const v of [NaN, Infinity, -Infinity])
      expect(S.safeParse({ ...base, params: { ...base.params, emergMean: v } }).success).toBe(false);
    const a = { ...base.actions[0]!, start: 1.5 };
    expect(S.safeParse({ ...base, actions: [a] }).success).toBe(false);
    expect(S.safeParse(base).success).toBe(true);
  });

  it('refuses a decompression bomb', async () => {
    const huge = { ...toScenarioData(initialState(today)), site: 'a'.repeat(200_000) };
    const token = await rawToken(huge);
    expect(token.length).toBeLessThan(8000);
    expect(await decodeScenario(token)).toMatchObject({ ok: false });
  });

  it('routes unknown paths to the forecast', () => {
    expect(parseHash('#/calibrate')).toEqual({ route: 'calibrate', share: null });
    expect(parseHash('#/nope?s=x')).toEqual({ route: 'forecast', share: 'x' });
    expect(parseHash('')).toEqual({ route: 'forecast', share: null });
  });
});

describe('preset scenarios', () => {
  for (const p of PRESETS) {
    it(`${p.name} is valid and shows actions helping`, () => {
      const data = p.build(today);
      expect(ScenarioSchema.safeParse(data).success).toBe(true);
      const res = runScenario({
        params: { ...defaultParams(), ...data.params },
        actions: data.actions.map((a, i) => ({ ...a, id: i })),
        horizon: data.horizon,
        runs: 200,
        seed: data.seed,
        startDate: today,
      });
      expect(res.withA.summary.waitBedDays).toBeLessThan(res.base.summary.waitBedDays);
    });
  }
});

describe('opening a shared link on a later day', () => {
  it('keeps calendar dates and drops finished actions', async () => {
    const { rebaseActions, daysSince } = await import('../src/state/store');
    expect(daysSince('2026-11-18', today)).toBe(2);
    expect(daysSince('2026-03-28', new Date(2026, 2, 30))).toBe(2); // across the clock change
    const acts = [
      { start: 1, days: 1 }, // finished
      { start: 2, days: 4 }, // nights 2-5 -> now 1-3
      { start: 5, days: 3 }, // -> 3-5
    ];
    expect(rebaseActions(acts, 2)).toEqual({
      actions: [
        { start: 1, days: 3 },
        { start: 3, days: 3 },
      ],
      dropped: 1,
    });
    expect(rebaseActions(acts, 0).actions).toEqual(acts);
    expect(rebaseActions([{ start: 3, days: 2 }], -2).actions).toEqual([{ start: 5, days: 2 }]);
  });
});
