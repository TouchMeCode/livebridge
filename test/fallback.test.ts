import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { SessionManager } from '../server/sessions.js';
import { createRefiner, TranslationError, type Refiner } from '../server/translate.js';
import { config } from '../server/config.js';
import type { Segment, TranslationStatus } from '../shared/protocol.js';

function fixture(refiner: Refiner, enabled = true) {
  let primaryCalls = 0;
  const segments: Segment[] = [];
  const statuses: TranslationStatus[] = [];
  const manager = new SessionManager({
    ttlMs: 3600000, maxSessions: 5, interimTranslateIntervalMs: 5,
    geminiFallbackEnabled: enabled, refiner,
    translator: { name: 'primary', official: false, async translate() { primaryCalls++; throw new TranslationError('primary quota', false, 429, 60000); } },
    events: { segment: (_id, segment) => segments.push(structuredClone(segment)), state() {}, cleared() {}, ended() {}, translationStatus: (_id, status) => statuses.push(status) },
  });
  const created = manager.create(); assert.ok(created.ok);
  const session = created.value.session;
  const speech = (id: string, text: string, isFinal = true) => assert.ok(manager.handleSpeech(session, { segmentId: id, text, isFinal }).ok);
  return { manager, session, segments, statuses, speech, primaryCalls: () => primaryCalls };
}
async function until(check: () => boolean) {
  const deadline = Date.now() + 2000;
  while (!check()) { if (Date.now() > deadline) throw new Error('fallback condition timed out'); await delay(5); }
}

test('429 uses Gemini for final, keeps order, and does not run refinement twice', async () => {
  let calls = 0;
  const f = fixture({ name: 'Gemini fake', async refine(text) { calls++; return `English ${text}`; } });
  f.speech('first', 'สวัสดี');
  await until(() => f.segments.at(-1)?.refined?.en === true);
  assert.equal(f.segments.at(-1)?.translations.en, 'English สวัสดี');
  assert.equal(f.segments.at(-1)?.seq, 1);
  assert.equal(calls, 1);
  assert.equal(f.statuses.at(-1)?.provider, 'Gemini fake');
  assert.equal(f.statuses.at(-1)?.ok, true);
});

test('interim failures do not consume Gemini quota; final does', async () => {
  let calls = 0;
  const f = fixture({ name: 'Gemini', async refine(text) { calls++; return text; } });
  f.speech('sentence', 'สวัสดี', false); await delay(25);
  assert.equal(calls, 0);
  f.speech('sentence', 'สวัสดีทุกคน', true);
  await until(() => f.segments.at(-1)?.refined?.en === true);
  assert.equal(calls, 1);
});

test('fallback can be disabled without changing existing failure behavior', async () => {
  let calls = 0;
  const f = fixture({ name: 'Gemini', async refine() { calls++; return 'Hello'; } }, false);
  f.speech('a', 'ไทย'); await until(() => f.segments.at(-1)?.translationFailed?.en === true);
  assert.equal(calls, 0);
});

test('when both providers fail, Thai is retained and failure is recoverable without a crash', async () => {
  const f = fixture({ name: 'Gemini', async refine() { throw new TranslationError('Gemini timeout', true); } });
  f.speech('a', 'ข้อความต้นฉบับ'); await until(() => f.segments.at(-1)?.translationFailed?.en === true);
  assert.equal(f.segments.at(-1)?.source, 'ข้อความต้นฉบับ');
  assert.equal(f.statuses.at(-1)?.ok, false);
  assert.equal(f.statuses.at(-1)?.provider, 'Gemini');
});

for (const action of ['clear', 'end', 'expire'] as const) {
  test(`late fallback is discarded after ${action}`, async () => {
    let resolve!: (value: string) => void;
    let started = false;
    const f = fixture({ name: 'Gemini', refine() { started = true; return new Promise((done) => { resolve = done; }); } });
    f.speech('a', 'เดิม'); await until(() => started);
    if (action === 'clear') f.manager.clear(f.session);
    if (action === 'end') f.manager.end(f.session, 'ended');
    if (action === 'expire') f.session.expiresAt = Date.now() - 1;
    const before = f.segments.length;
    resolve('late output'); await delay(25);
    assert.equal(f.segments.length, before);
  });
}

test('primary 429 is paused for its retry period instead of repeated for every sentence', async (t) => {
  let now = 100000;
  t.mock.method(Date, 'now', () => now);
  const f = fixture({ name: 'Gemini', async refine(text) { return text; } });
  f.speech('a', 'หนึ่ง'); await delay(10);
  f.speech('b', 'สอง'); await delay(10);
  assert.equal(f.primaryCalls(), 1);
  now += 60001;
  f.speech('c', 'สาม'); await delay(10);
  assert.equal(f.primaryCalls(), 2);
});

test('fallback receives the preceding three complete paragraphs in speaking order', async () => {
  const contexts: unknown[] = [];
  const f = fixture({ name: 'Gemini', async refine(text, _from, _to, context) { contexts.push(context); return `English ${text}`; } });
  for (let i = 1; i <= 5; i++) { f.speech(`p-${i}`, `ไทย ${i}`); await until(() => f.segments.at(-1)?.refined?.en === true); }
  assert.deepEqual(contexts.at(-1), [2, 3, 4].map((i) => ({ source: `ไทย ${i}`, translation: `English ไทย ${i}` })));
});

test('without Gemini, a transient primary failure still retries and can recover', async () => {
  let calls = 0;
  const emitted: Segment[] = [];
  const manager = new SessionManager({
    ttlMs: 3600000, maxSessions: 5, interimTranslateIntervalMs: 5,
    translator: { name: 'primary', official: true, async translate() {
      calls++;
      if (calls === 1) throw new TranslationError('temporary primary failure', true, 503);
      return 'Recovered translation';
    } },
    events: { segment: (_id, segment) => emitted.push(structuredClone(segment)), state() {}, cleared() {}, ended() {}, translationStatus() {} },
  });
  const created = manager.create(); assert.ok(created.ok);
  assert.ok(manager.handleSpeech(created.value.session, { segmentId: 'retry', text: 'ทดสอบกู้คืน', isFinal: true }).ok);
  await until(() => emitted.at(-1)?.translations.en === 'Recovered translation');
  assert.equal(calls, 2);
  assert.ok(!emitted.at(-1)?.translationFailed?.en);
});

test('readiness endpoint policy supports fallback and deduplicates simultaneous checks', async () => {
  let calls = 0;
  const f = fixture({ name: 'Gemini', async refine() { calls++; await delay(10); return 'Hello'; } });
  const checks = await Promise.all([f.manager.checkTranslation(), f.manager.checkTranslation()]);
  assert.equal(calls, 1);
  assert.deepEqual(checks, [{ sample: 'Hello', provider: 'Gemini' }, { sample: 'Hello', provider: 'Gemini' }]);
});

test('Flash-Lite requests minimal thinking and respects upstream Retry-After after 429', async (t) => {
  let now = 100000;
  let calls = 0;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    calls++;
    assert.equal(JSON.parse(init.body as string).generationConfig.thinkingConfig.thinkingLevel, 'MINIMAL');
    if (calls === 1) return new Response('', { status: 429, headers: { 'retry-after': '20' } });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Hello' }] } }] }));
  });
  const refiner = createRefiner({ ...config, geminiApiKey: 'test-only', geminiModel: 'gemini-3.5-flash-lite', geminiMaxRpm: 10 })!;
  await assert.rejects(refiner.refine('หนึ่ง', 'th', 'en', []));
  await assert.rejects(refiner.refine('สอง', 'th', 'en', []));
  assert.equal(calls, 1);
  now += 20001;
  assert.equal(await refiner.refine('สาม', 'th', 'en', []), 'Hello');
  assert.equal(calls, 2);
});
