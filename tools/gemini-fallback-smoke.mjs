// Built server + real Gemini REST + two real Socket.IO clients.
// Only the primary translator is forced to return 429, within this test process.
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { createApp } from '../dist-server/server/app.js';
import { config } from '../dist-server/server/config.js';
import { TranslationError } from '../dist-server/server/translate.js';

assert.ok(config.geminiApiKey, 'Set GEMINI_API_KEY in the process environment');
const app = createApp({
  config: { ...config, isProduction: false, presenterAccessKey: 'local-smoke-only', geminiFallbackEnabled: true },
  translator: { name: 'Test primary 429', official: false, async translate() { throw new TranslationError('Test primary quota', false, 429, 60000); } },
});
const sockets = [];
const ack = (socket, event, ...args) => new Promise((resolve, reject) => {
  socket.timeout(8000).emit(event, ...args, (error, response) => error ? reject(error) : resolve(response));
});
try {
  await new Promise((resolve) => app.httpServer.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${app.httpServer.address().port}`;
  const connect = async () => {
    const socket = io(origin, { transports: ['websocket'], forceNew: true, timeout: 8000 });
    sockets.push(socket);
    await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
    return socket;
  };
  const response = await fetch(`${origin}/api/sessions`, { method: 'POST', headers: { 'x-access-key': 'local-smoke-only' } });
  assert.equal(response.status, 201);
  const created = await response.json();
  const presenter = await connect();
  assert.ok((await ack(presenter, 'presenter:join', { sessionId: created.sessionId, token: created.presenterToken })).ok);
  const audience = [await connect(), await connect()];
  for (const socket of audience) assert.ok((await ack(socket, 'audience:join', { sessionId: created.sessionId, lang: 'en' })).ok);
  const started = Date.now();
  const results = audience.map((socket) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Gemini fallback timeout')), 12000);
    socket.on('segment', (segment) => {
      if (segment.id === 'gemini-smoke' && segment.translations.en) { clearTimeout(timer); resolve(segment); }
    });
  }));
  presenter.emit('presenter:speech', { segmentId: 'gemini-smoke', text: 'สวัสดีครับ ยินดีต้อนรับสู่การนำเสนอผลงาน', isFinal: true });
  const translated = await Promise.all(results);
  assert.equal(translated[0].translations.en, translated[1].translations.en);
  assert.ok(/[a-z]/i.test(translated[0].translations.en));
  assert.equal(translated[0].refined.en, true);
  const publicConfig = await (await fetch(`${origin}/api/config`)).text();
  assert.ok(!publicConfig.includes(config.geminiApiKey));
  assert.ok((await ack(presenter, 'presenter:end')).ok);
  console.log(`PASS built server: forced primary 429 → real ${config.geminiModel} → two WebSocket audiences (${Date.now() - started}ms): ${translated[0].translations.en}`);
  console.log('PASS public config excludes key; presenter ends the session');
} finally {
  for (const socket of sockets) socket.disconnect();
  await app.close();
}
