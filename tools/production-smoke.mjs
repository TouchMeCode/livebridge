// Run against `npm start` on localhost. All translation calls are real.
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { config } from '../server/config.ts';

const origin = `http://localhost:${config.port}`;
const sockets = [];
let presenter;
let credentials;
const ack = (socket, event, ...args) => new Promise((resolve, reject) => {
  socket.timeout(8000).emit(event, ...args, (error, response) => error ? reject(error) : resolve(response));
});
async function connect() {
  const socket = io(origin, { transports: ['websocket'], forceNew: true, timeout: 8000 });
  sockets.push(socket);
  await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
  return socket;
}
try {
  assert.equal((await fetch(`${origin}/api/health`)).status, 200);
  for (const route of ['/', '/s/abcdefghjk']) {
    const response = await fetch(`${origin}${route}`);
    assert.equal(response.status, 200);
    assert.ok((await response.text()).includes('LIVEBRIDGE'));
  }
  const created = await fetch(`${origin}/api/sessions`, { method: 'POST', headers: { 'x-access-key': config.presenterAccessKey } });
  assert.equal(created.status, 201);
  credentials = await created.json();
  presenter = await connect();
  assert.ok((await ack(presenter, 'presenter:join', { sessionId: credentials.sessionId, token: credentials.presenterToken })).ok);
  const audience = [await connect(), await connect()];
  for (const socket of audience) assert.ok((await ack(socket, 'audience:join', { sessionId: credentials.sessionId, lang: 'en' })).ok);
  const started = Date.now();
  const translated = audience.map((socket) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('real translation timeout')), 15000);
    socket.on('segment', (segment) => {
      if (segment.id === 'production-smoke' && segment.final && segment.translations.en) { clearTimeout(timer); resolve(segment); }
    });
  }));
  presenter.emit('presenter:speech', { segmentId: 'production-smoke', text: 'สวัสดีครับ ยินดีต้อนรับสู่การนำเสนอผลงาน', isFinal: true });
  const segments = await Promise.all(translated);
  assert.equal(segments[0].translations.en, segments[1].translations.en);
  assert.ok(/[a-z]/i.test(segments[0].translations.en));
  console.log(`PASS production: HTTP health + both SPA routes, real WebSocket/translator → two audience clients (${Date.now() - started}ms): ${segments[0].translations.en}`);
  const ended = audience.map((socket) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('end event timeout')), 8000);
    socket.once('session:ended', ({reason}) => { clearTimeout(timer); resolve(reason); });
  }));
  assert.ok((await ack(presenter, 'presenter:end')).ok);
  assert.deepEqual(await Promise.all(ended), ['ended', 'ended']);
  credentials = null;
  console.log('PASS production: both audience clients receive session end');
} finally {
  if (credentials && presenter?.connected) await ack(presenter, 'presenter:end').catch(() => {});
  for (const socket of sockets) socket.disconnect();
}
