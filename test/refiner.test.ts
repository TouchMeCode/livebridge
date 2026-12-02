import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { config } from '../server/config.js';
import { createRefiner, RefinementSkipped, type Refiner, type RefinementContext } from '../server/translate.js';
import { SessionManager } from '../server/sessions.js';
import type { Segment, RefinementStatus } from '../shared/protocol.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (cause: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function fixture(refiner: Refiner | null) {
  const updates: Segment[] = [];
  const statuses: RefinementStatus[] = [];
  const manager = new SessionManager({
    refiner, translator: { name: 'fast', official: true, translate: async (text) => `fast: ${text}` },
    ttlMs: 60000, maxSessions: 5, interimTranslateIntervalMs: 5,
    events: {
      segment: (_id, segment) => updates.push(structuredClone(segment)), cleared() {}, state() {}, ended() {}, translationStatus() {},
      refinementStatus: (_id, status) => statuses.push(status),
    },
  });
  const created = manager.create();
  assert.ok(created.ok);
  const session = created.value.session;
  const speech = (id: string, text: string, final = true) => assert.ok(manager.handleSpeech(session, { segmentId: id, text, isFinal: final }).ok);
  return { manager, session, speech, updates, statuses };
}
async function until(check: () => boolean) {
  const end = Date.now() + 2000;
  while (!check()) { if (Date.now() > end) throw new Error('test condition timed out'); await delay(5); }
}

test('refinement publishes fast result first, then replaces the final translation', async () => {
  const pending = deferred<string>();
  const f = fixture({ name: 'fake Gemini', refine: () => pending.promise });
  f.speech('a', 'สวัสดี');
  await until(() => f.updates.some((s) => s.translations.en === 'fast: สวัสดี'));
  assert.equal(f.updates.at(-1)?.refined?.en, undefined);
  pending.resolve('Hello');
  await until(() => f.updates.at(-1)?.refined?.en === true);
  assert.equal(f.updates.at(-1)?.translations.en, 'Hello');
  assert.equal(f.statuses.at(-1)?.state, 'on');
});

test('refinement failure leaves the fast translation and reports only refiner error', async () => {
  const f = fixture({ name: 'fake', refine: async () => { throw new Error('secret raw response'); } });
  f.speech('a', 'ทดสอบ');
  await until(() => f.statuses.length > 0);
  assert.equal(f.updates.at(-1)?.translations.en, 'fast: ทดสอบ');
  assert.equal(f.updates.at(-1)?.translationFailed?.en, undefined);
  assert.equal(f.statuses.at(-1)?.state, 'error');
  assert.ok(!JSON.stringify(f.statuses).includes('secret'));
});

for (const action of ['clear', 'end', 'expire', 'reuse-id'] as const) {
  test(`late refinement is discarded after ${action}`, async () => {
    const pending = deferred<string>();
    let calls = 0;
    const f = fixture({ name: 'fake', refine: () => { calls++; return calls === 1 ? pending.promise : Promise.resolve('new text'); } });
    f.speech('a', 'เก่า'); await until(() => calls === 1);
    if (action === 'clear' || action === 'reuse-id') f.manager.clear(f.session);
    if (action === 'end') f.manager.end(f.session, 'ended');
    if (action === 'expire') f.session.expiresAt = Date.now() - 1;
    if (action === 'reuse-id') { f.speech('a', 'ใหม่'); await until(() => calls === 2); }
    const updateCount = f.updates.length;
    pending.resolve('stale'); await delay(30);
    assert.equal(f.updates.length, updateCount);
    assert.ok(!f.updates.some((s) => s.translations.en === 'stale'));
  });
}

test('only final segments are refined and context is exactly the preceding three finals', async () => {
  const calls: {text: string; context: RefinementContext[]}[] = [];
  const f = fixture({ name: 'fake', async refine(text, _from, _to, context) { calls.push({ text, context }); return `refined: ${text}`; } });
  f.speech('interim', 'ยังพูดอยู่', false); await delay(20); assert.equal(calls.length, 0);
  for (let i = 1; i <= 5; i++) {
    f.speech(`final-${i}`, `ประโยค ${i}`);
    await until(() => f.updates.some((s) => s.id === `final-${i}` && s.refined?.en));
  }
  assert.deepEqual(calls.at(-1)?.context, [2, 3, 4].map((i) => ({ source: `ประโยค ${i}`, translation: `refined: ประโยค ${i}` })));
});

test('createRefiner is disabled without a key', () => assert.equal(createRefiner({ ...config, geminiApiKey: '' }), null));

test('Gemini REST request uses server key, low thinking, bounded context, strips quotes/thoughts', async (t) => {
  let request: {url: string; init?: RequestInit} | undefined;
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    request = { url, init };
    return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'private thought', thought: true }, { text: '  “ Hello ' }, { text: 'world ”  ' }] } }] }));
  });
  const refiner = createRefiner({ ...config, geminiApiKey: 'test-secret', geminiModel: 'gemini-3.8-flash' })!;
  assert.equal(await refiner.refine('สวัสดี', 'th', 'en', [1, 2, 3, 4].map((i) => ({ source: String(i), translation: String(i) }))), 'Hello world');
  assert.ok(request?.url.endsWith('/gemini-3.8-flash:generateContent'));
  assert.ok(!request.url.includes('test-secret'));
  assert.equal((request.init?.headers as Record<string, string>)['x-goog-api-key'], 'test-secret');
  const body = JSON.parse(request.init?.body as string);
  assert.equal(body.generationConfig.temperature, 0.2);
  assert.equal(body.generationConfig.thinkingConfig.thinkingLevel, 'LOW');
  assert.equal(JSON.parse(body.contents[0].parts[0].text).context.length, 3);
});

test('RPM cap skips immediately, is shared across sessions, and resets after rolling minute', async (t) => {
  let now = 100000;
  t.mock.method(Date, 'now', () => now);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => { calls++; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Hello' }] } }] })); });
  const refiner = createRefiner({ ...config, geminiApiKey: 'test', geminiMaxRpm: 1 })!;
  await refiner.refine('หนึ่ง', 'th', 'en', []);
  await assert.rejects(refiner.refine('สอง', 'th', 'en', []), RefinementSkipped);
  assert.equal(calls, 1);
  now += 60000;
  assert.equal(await refiner.refine('สาม', 'th', 'en', []), 'Hello');
  assert.equal(calls, 2);
});

test('RPM skip keeps fast captions and leaves AI status on', async () => {
  const f = fixture({ name: 'fake', async refine() { throw new RefinementSkipped('RPM'); } });
  f.speech('a', 'ทดสอบ'); await until(() => f.statuses.length > 0);
  assert.equal(f.statuses.at(-1)?.state, 'on');
  assert.equal(f.updates.at(-1)?.translations.en, 'fast: ทดสอบ');
});

for (const response of [new Response('', { status: 429 }), new Response(JSON.stringify({ candidates: [] })), new Response(JSON.stringify({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'partial' }] } }] }))]) {
  test(`Gemini rejects unusable response (HTTP ${response.status})`, async (t) => {
    t.mock.method(globalThis, 'fetch', async () => response);
    const refiner = createRefiner({ ...config, geminiApiKey: 'test' })!;
    await assert.rejects(refiner.refine('ทดสอบ', 'th', 'en', []));
  });
}

test('Gemini request has a working abort timeout', async (t) => {
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true });
  }));
  const keepAlive = setTimeout(() => {}, 200);
  try {
    await assert.rejects(createRefiner({ ...config, geminiApiKey: 'test', geminiTimeoutMs: 15 })!.refine('ทดสอบ', 'th', 'en', []), /timeout/);
  } finally { clearTimeout(keepAlive); }
});

test('real Gemini refinement (network; requires GEMINI_API_KEY)', { skip: !config.geminiApiKey }, async () => {
  const result = await createRefiner(config)!.refine('ยินดีต้อนรับสู่การนำเสนอของเรา', 'th', 'en', []);
  assert.ok(/[a-z]/i.test(result));
  console.log(`Gemini model=${config.geminiModel}: ${result}`);
});
