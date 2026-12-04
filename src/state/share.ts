// Shareable scenario links: inputs and actions in the URL hash, compressed, versioned and validated.
// Format: #/forecast?s=v1.<base64url(deflate-raw(JSON))>
import { SharePayloadSchema, type ScenarioData, type SharePayload } from './schema';

export const SHARE_VERSION = 'v1';
const MAX_ENCODED = 8_000; // characters of the s= value
const MAX_JSON = 64_000; // bytes after decompression

function toB64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64Url(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('bad characters');
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipe(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
  limit: number,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  void writer
    .write(bytes as Uint8Array<ArrayBuffer>)
    .then(() => writer.close())
    .catch(() => undefined);
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      throw new Error('too large');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

/** Rounds floats so links stay short; the model inputs are not sensitive to the 6th significant figure. */
function compact<T extends ScenarioData>(d: T): T {
  const r = (x: number) => Math.round(x * 1e6) / 1e6;
  return {
    ...d,
    params: Object.fromEntries(
      Object.entries(d.params).map(([k, v]) => [k, Array.isArray(v) ? v.map(r) : r(v as number)]),
    ) as T['params'],
  };
}

export async function encodeScenario(d: ScenarioData, anchor: string): Promise<string> {
  const json = JSON.stringify(compact({ ...d, anchor }));
  const z = await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw'), MAX_JSON);
  return `${SHARE_VERSION}.${toB64Url(z)}`;
}

export type DecodeResult = { ok: true; data: SharePayload } | { ok: false; error: string };

export async function decodeScenario(token: string): Promise<DecodeResult> {
  if (token.length > MAX_ENCODED) return { ok: false, error: 'The shared link is too long.' };
  const dot = token.indexOf('.');
  const ver = dot > 0 ? token.slice(0, dot) : '';
  if (ver !== SHARE_VERSION)
    return {
      ok: false,
      error: 'The shared link was made by a different version of this app and cannot be read.',
    };
  try {
    const bytes = await pipe(
      fromB64Url(token.slice(dot + 1)),
      new DecompressionStream('deflate-raw'),
      MAX_JSON,
    );
    const raw: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    const parsed = SharePayloadSchema.safeParse(raw);
    if (!parsed.success)
      return { ok: false, error: 'The shared link contains settings outside the allowed ranges.' };
    return { ok: true, data: parsed.data };
  } catch {
    return { ok: false, error: 'The shared link is damaged or incomplete.' };
  }
}

// ---------- hash routing ----------
export const ROUTES = ['forecast', 'calibrate', 'method', 'about'] as const;
export type Route = (typeof ROUTES)[number];

export function parseHash(hash: string): { route: Route; share: string | null } {
  const h = hash.replace(/^#\/?/, '');
  const [path = '', query = ''] = h.split('?', 2);
  const route = (ROUTES as readonly string[]).includes(path) ? (path as Route) : 'forecast';
  const share = new URLSearchParams(query).get('s');
  return { route, share };
}

export function shareUrl(locationHref: string, token: string): string {
  const u = new URL(locationHref);
  u.hash = `#/forecast?s=${token}`;
  return u.toString();
}
