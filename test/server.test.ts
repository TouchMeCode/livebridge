// Integration tests: a real HTTP + Socket.IO server on a random port, real socket.io-client connections.
// Most tests use a predictable in-test translator so results can be asserted exactly;
// the last test calls the translation provider configured in .env (real network call).
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, test } from 'node:test';
import { io as connect, type Socket } from 'socket.io-client';
import type {
  AckResult,
  ClientToServerEvents,
  CreateSessionResponse,
  Segment,
  ServerToClientEvents,
  SessionSnapshot,
} from '../shared/protocol.js';
import { createApp, type App } from '../server/app.js';
import { config } from '../server/config.js';
import { TranslationError, createTranslator, type Translator } from '../server/translate.js';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const ACCESS_KEY = 'test-key';

/** Translator for tests: "[en] <text>", optional delay per call, can be told to fail. */
function fakeTranslator() {
  const state = { calls: 0, fail: false, delayFor: (_text: string) => 0 };
  const translator: Translator = {
    name: 'fake',
    official: true,
    async translate(text, _from, to) {
      state.calls++;
      const delay = state.delayFor(text);
      if (delay) await new Promise((r) => setTimeout(r, delay));
      if (state.fail) throw new TranslationError('simulated outage', false);
      return `[${to}] ${text}`;
    },
  };
  return { translator, state };
}

const fake = fakeTranslator();
let app: App;
let baseUrl: string;
const sockets: ClientSocket[] = [];

before(async () => {
  app = createApp({
    config: { ...config, presenterAccessKey: ACCESS_KEY, geminiApiKey: 'test-server-only-gemini-secret', googleApiKey: 'test-google-secret', azureKey: 'test-azure-secret', interimTranslateIntervalMs: 50, sessionTtlMinutes: 60 },
    translator: fake.translator,
    refiner: null,
    sessionCreateLimit: 10_000, // tests create many sessions from one IP; the limiter has its own test
  });
  await new Promise<void>((resolve) => app.httpServer.listen(0, resolve));
  baseUrl = `http://localhost:${(app.httpServer.address() as AddressInfo).port}`;
});

test('session creation is rate limited per IP', async () => {
  const limited = createApp({
    config: { ...config, presenterAccessKey: '' },
    translator: fake.translator,
    refiner: null,
    sessionCreateLimit: 3,
  });
  await new Promise<void>((resolve) => limited.httpServer.listen(0, resolve));
  const url = `http://localhost:${(limited.httpServer.address() as AddressInfo).port}/api/sessions`;
  try {
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) statuses.push((await fetch(url, { method: 'POST' })).status);
    assert.deepEqual(statuses, [201, 201, 201, 429]);
  } finally {
    await limited.close();
  }
});

after(async () => {
  for (const s of sockets) s.disconnect();
  await app.close();
});

async function createSession(key = ACCESS_KEY): Promise<{ status: number; body: CreateSessionResponse }> {
  const res = await fetch(`${baseUrl}/api/sessions`, { method: 'POST', headers: { 'x-access-key': key } });
  return { status: res.status, body: (await res.json()) as CreateSessionResponse };
}

async function client(): Promise<ClientSocket> {
  const s: ClientSocket = connect(baseUrl, { transports: ['websocket'], forceNew: true });
  sockets.push(s);
  await new Promise<void>((resolve, reject) => {
    s.once('connect', () => resolve());
    s.once('connect_error', reject);
  });
  return s;
}

function presenterJoin(s: ClientSocket, sessionId: string, token: string) {
  return new Promise<AckResult<SessionSnapshot>>((resolve) => s.emit('presenter:join', { sessionId, token }, resolve));
}

function audienceJoin(s: ClientSocket, sessionId: string, lang = 'en') {
  return new Promise<AckResult<SessionSnapshot>>((resolve) => s.emit('audience:join', { sessionId, lang }, resolve));
}

/** Collects every segment update a socket receives, keyed by id (last version wins). */
function collect(s: ClientSocket) {
  const latest = new Map<string, Segment>();
  const all: Segment[] = [];
  s.on('segment', (seg) => {
    latest.set(seg.id, seg);
    all.push(seg);
  });
  return { latest, all };
}

async function waitFor(check: () => boolean, timeoutMs = 2000, label = 'condition'): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error(`Timed out waiting for ${label}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function liveSession() {
  const { body } = await createSession();
  const presenter = await client();
  const joined = await presenterJoin(presenter, body.sessionId, body.presenterToken);
  assert.equal(joined.ok, true);
  return { ...body, presenter };
}

describe('HTTP API', () => {
  test('health and config respond; config never contains secrets', async () => {
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    const cfgText = await (await fetch(`${baseUrl}/api/config`)).text();
    const cfg = JSON.parse(cfgText);
    assert.equal(cfg.requiresAccessKey, true);
    assert.ok(!cfgText.includes(ACCESS_KEY), 'access key must not leak');
    for (const secret of ['test-server-only-gemini-secret', 'test-google-secret', 'test-azure-secret']) assert.ok(!cfgText.includes(secret), 'API keys must not leak');
    assert.equal(cfg.refinerName, '');
  });

  test('creating a session requires the presenter access key', async () => {
    const denied = await createSession('wrong');
    assert.equal(denied.status, 401);
    const ok = await createSession();
    assert.equal(ok.status, 201);
    assert.match(ok.body.sessionId, /^[a-z2-9]{10}$/);
    assert.ok(ok.body.presenterToken.length >= 40);
  });

  test('session IDs are unique', async () => {
    const ids = new Set<string>();
    for (let i = 0; i < 20; i++) ids.add((await createSession()).body.sessionId);
    assert.equal(ids.size, 20);
  });
});

describe('Session access control', () => {
  test('invalid and unknown session IDs are rejected with clear codes', async () => {
    const s = await client();
    const bad = await audienceJoin(s, 'not valid!');
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.error, 'INVALID_SESSION');
    const unknown = await audienceJoin(s, 'abcdefghjk');
    assert.equal(unknown.ok, false);
    if (!unknown.ok) assert.equal(unknown.error, 'SESSION_NOT_FOUND');
  });

  test('wrong presenter token cannot take control', async () => {
    const { body } = await createSession();
    const s = await client();
    const res = await presenterJoin(s, body.sessionId, 'x'.repeat(43));
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.error, 'UNAUTHORIZED');
  });

  test('audience members cannot inject speech', async () => {
    const { sessionId, presenter } = await liveSession();
    const audience = await client();
    await audienceJoin(audience, sessionId);
    const seen = collect(presenter);
    audience.emit('presenter:speech', { segmentId: 'evil-1', text: 'hacked', isFinal: true });
    await pause(150);
    assert.equal(seen.all.length, 0);
  });

  test('oversized text is rejected', async () => {
    const { sessionId, presenter } = await liveSession();
    const audience = await client();
    await audienceJoin(audience, sessionId);
    const seen = collect(audience);
    presenter.emit('presenter:speech', { segmentId: 'big-1', text: 'ก'.repeat(1001), isFinal: true });
    await pause(150);
    assert.equal(seen.all.length, 0);
  });
});

describe('Live captions', () => {
  test('final speech is translated and reaches several audience devices', async () => {
    const { sessionId, presenter } = await liveSession();
    const a1 = await client();
    const a2 = await client();
    const a3 = await client();
    const c1 = collect(a1);
    const c2 = collect(a2);
    const c3 = collect(a3);
    await Promise.all([audienceJoin(a1, sessionId), audienceJoin(a2, sessionId), audienceJoin(a3, sessionId)]);

    presenter.emit('presenter:speech', { segmentId: 'r1-0', text: 'สวัสดีครับ', isFinal: true });
    for (const c of [c1, c2, c3]) {
      await waitFor(() => c.latest.get('r1-0')?.translations.en === '[en] สวัสดีครับ', 2000, 'translation');
      assert.equal(c.latest.get('r1-0')?.final, true);
      assert.equal(c.latest.get('r1-0')?.source, 'สวัสดีครับ');
    }
  });

  test('interim text is shown then replaced by the final version', async () => {
    const { sessionId, presenter } = await liveSession();
    const a = await client();
    const c = collect(a);
    await audienceJoin(a, sessionId);

    presenter.emit('presenter:speech', { segmentId: 'r2-0', text: 'วันนี้', isFinal: false });
    await waitFor(() => c.latest.get('r2-0')?.source === 'วันนี้', 2000, 'interim');
    assert.equal(c.latest.get('r2-0')?.final, false);
    await waitFor(() => c.latest.get('r2-0')?.translations.en === '[en] วันนี้', 2000, 'interim translation');

    presenter.emit('presenter:speech', { segmentId: 'r2-0', text: 'วันนี้อากาศดี', isFinal: true });
    await waitFor(() => c.latest.get('r2-0')?.translations.en === '[en] วันนี้อากาศดี', 2000, 'final translation');
    assert.equal(c.latest.get('r2-0')?.final, true);
  });

  test('duplicates after final are ignored (no repeated captions)', async () => {
    const { sessionId, presenter } = await liveSession();
    const a = await client();
    const c = collect(a);
    await audienceJoin(a, sessionId);

    presenter.emit('presenter:speech', { segmentId: 'r3-0', text: 'ขอบคุณครับ', isFinal: true });
    await waitFor(() => c.latest.get('r3-0')?.translations.en !== undefined, 2000, 'translation');
    const countBefore = c.all.length;
    presenter.emit('presenter:speech', { segmentId: 'r3-0', text: 'ขอบคุณครับ', isFinal: true });
    presenter.emit('presenter:speech', { segmentId: 'r3-0', text: 'ขอบคุณ', isFinal: false });
    await pause(200);
    assert.equal(c.all.length, countBefore, 'no further updates for a final segment');
    assert.equal(c.latest.get('r3-0')?.source, 'ขอบคุณครับ');
  });

  test('a slow interim translation never overwrites the final one', async () => {
    const { sessionId, presenter } = await liveSession();
    const a = await client();
    const c = collect(a);
    await audienceJoin(a, sessionId);

    // The interim translation takes 400 ms, the final one is instant -> interim result arrives last.
    fake.state.delayFor = (text) => (text === 'ช้ามาก' ? 400 : 0);
    try {
      presenter.emit('presenter:speech', { segmentId: 'r4-0', text: 'ช้ามาก', isFinal: false });
      await pause(80); // let the interim translation start
      presenter.emit('presenter:speech', { segmentId: 'r4-0', text: 'ช้ามากเลย', isFinal: true });
      await pause(600);
      assert.equal(c.latest.get('r4-0')?.translations.en, '[en] ช้ามากเลย');
    } finally {
      fake.state.delayFor = () => 0;
    }
  });

  test('segments keep speaking order via seq', async () => {
    const { sessionId, presenter } = await liveSession();
    for (let i = 0; i < 5; i++) {
      presenter.emit('presenter:speech', { segmentId: `r5-${i}`, text: `ประโยค ${i}`, isFinal: true });
    }
    await pause(200);
    const late = await client();
    const snap = await audienceJoin(late, sessionId);
    assert.equal(snap.ok, true);
    if (snap.ok) {
      const ids = snap.data.segments.map((s) => s.id);
      assert.deepEqual(ids, ['r5-0', 'r5-1', 'r5-2', 'r5-3', 'r5-4']);
      const seqs = snap.data.segments.map((s) => s.seq);
      assert.deepEqual([...seqs].sort((x, y) => x - y), seqs);
    }
  });

  test('audience joining mid-talk gets history and then live updates', async () => {
    const { sessionId, presenter } = await liveSession();
    presenter.emit('presenter:speech', { segmentId: 'r6-0', text: 'ก่อนหน้า', isFinal: true });
    await pause(100);
    const late = await client();
    const c = collect(late);
    const snap = await audienceJoin(late, sessionId);
    assert.equal(snap.ok && snap.data.segments[0]?.translations.en, '[en] ก่อนหน้า');
    presenter.emit('presenter:speech', { segmentId: 'r6-1', text: 'หลังจากนั้น', isFinal: true });
    await waitFor(() => c.latest.get('r6-1')?.translations.en === '[en] หลังจากนั้น', 2000, 'live update');
  });

  test('audience count and presenter live/waiting state are broadcast', async () => {
    const { sessionId, presenter } = await liveSession();
    const counts: number[] = [];
    presenter.on('audience:count', (n) => counts.push(n));
    const a = await client();
    const states: boolean[] = [];
    a.on('session:state', (s) => states.push(s.live));
    await audienceJoin(a, sessionId);
    await waitFor(() => counts.at(-1) === 1, 2000, 'count=1');
    presenter.emit('presenter:live', { live: true });
    await waitFor(() => states.at(-1) === true, 2000, 'live=true');
    a.disconnect();
    await waitFor(() => counts.at(-1) === 0, 2000, 'count=0');
  });

  test('clear transcript empties every screen', async () => {
    const { sessionId, presenter } = await liveSession();
    const a = await client();
    await audienceJoin(a, sessionId);
    let cleared = false;
    a.on('cleared', () => (cleared = true));
    presenter.emit('presenter:speech', { segmentId: 'r7-0', text: 'ลบทิ้ง', isFinal: true });
    await pause(100);
    const res = await new Promise<AckResult>((r) => presenter.emit('presenter:clear', r));
    assert.equal(res.ok, true);
    await waitFor(() => cleared, 2000, 'cleared event');
    const other = await client();
    const snap = await audienceJoin(other, sessionId);
    assert.equal(snap.ok && snap.data.segments.length, 0);
  });
});

describe('Failures and recovery', () => {
  test('translation API failure is reported to the presenter and marked on the segment', async () => {
    const { sessionId, presenter } = await liveSession();
    const a = await client();
    const c = collect(a);
    await audienceJoin(a, sessionId);
    const statuses: boolean[] = [];
    presenter.on('translation:status', (s) => statuses.push(s.ok));
    fake.state.fail = true;
    try {
      presenter.emit('presenter:speech', { segmentId: 'r8-0', text: 'ล้มเหลว', isFinal: true });
      await waitFor(() => statuses.includes(false), 2000, 'error status');
      await waitFor(() => c.latest.get('r8-0')?.translationFailed?.en === true, 2000, 'failed flag');
      assert.equal(c.latest.get('r8-0')?.source, 'ล้มเหลว', 'Thai text still delivered');
    } finally {
      fake.state.fail = false;
    }
    presenter.emit('presenter:speech', { segmentId: 'r8-1', text: 'กลับมาแล้ว', isFinal: true });
    await waitFor(() => statuses.at(-1) === true, 2000, 'recovered status');
  });

  test('audience reconnects and receives the full transcript again', async () => {
    const { sessionId, presenter } = await liveSession();
    const a = await client();
    await audienceJoin(a, sessionId);
    a.disconnect();
    presenter.emit('presenter:speech', { segmentId: 'r9-0', text: 'ระหว่างหลุด', isFinal: true });
    await pause(100);
    a.connect();
    await new Promise<void>((r) => a.once('connect', () => r()));
    const snap = await audienceJoin(a, sessionId);
    assert.equal(snap.ok && snap.data.segments.some((s) => s.id === 'r9-0'), true);
  });

  test('presenter refresh: same token takes over, old tab is told', async () => {
    const { sessionId, presenterToken, presenter } = await liveSession();
    let replaced = false;
    presenter.on('presenter:replaced', () => (replaced = true));
    const tab2 = await client();
    const res = await presenterJoin(tab2, sessionId, presenterToken);
    assert.equal(res.ok, true);
    await waitFor(() => replaced, 2000, 'replaced event');
    // The old tab no longer controls the session.
    const a = await client();
    const c = collect(a);
    await audienceJoin(a, sessionId);
    presenter.emit('presenter:speech', { segmentId: 'old-0', text: 'แท็บเก่า', isFinal: true });
    await pause(150);
    assert.equal(c.all.length, 0);
  });

  test('ending the session notifies every audience member and blocks re-join', async () => {
    const { sessionId, presenter } = await liveSession();
    const a = await client();
    const b = await client();
    await audienceJoin(a, sessionId);
    await audienceJoin(b, sessionId);
    const reasons: string[] = [];
    a.on('session:ended', (e) => reasons.push(e.reason));
    b.on('session:ended', (e) => reasons.push(e.reason));
    const res = await new Promise<AckResult>((r) => presenter.emit('presenter:end', r));
    assert.equal(res.ok, true);
    await waitFor(() => reasons.length === 2, 2000, 'ended events');
    assert.deepEqual(reasons, ['ended', 'ended']);
    const again = await audienceJoin(await client(), sessionId);
    assert.equal(!again.ok && again.error, 'SESSION_ENDED');
  });

  test('expired sessions notify audience and are rejected', async () => {
    const { sessionId } = await liveSession();
    const a = await client();
    await audienceJoin(a, sessionId);
    let reason = '';
    a.on('session:ended', (e) => (reason = e.reason));
    const session = app.manager.get(sessionId)!;
    app.manager.sweep(session.expiresAt + 1); // jump the clock past expiry
    await waitFor(() => reason === 'expired', 2000, 'expired event');
    const again = await audienceJoin(await client(), sessionId);
    assert.equal(!again.ok && again.error, 'SESSION_EXPIRED');
  });

  test('unavailable ("coming soon") languages are refused', async () => {
    const { presenter } = await liveSession();
    const res = await new Promise<AckResult>((r) =>
      presenter.emit('presenter:config', { sourceLang: 'th-TH', targetLang: 'ja' }, r),
    );
    assert.equal(res.ok, false);
  });
});

describe('Real translation provider (network)', () => {
  test(`configured provider translates Thai to English`, async () => {
    const real = createTranslator(config);
    const started = Date.now();
    const out = await real.translate('สวัสดีครับ ยินดีต้อนรับสู่การนำเสนอผลงาน', 'th', 'en');
    console.log(`  provider=${real.name} latency=${Date.now() - started}ms -> "${out}"`);
    assert.match(out, /[a-z]/i);
    assert.doesNotMatch(out, /[฀-๿]/, 'output should not contain Thai characters');
  });
});
