// Local integration harness: Chrome + built UI + real HTTP/Socket.IO. No browser-test dependency.
// Only this test injects speech/audio fakes; production code always uses the browser APIs.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { createApp } from '../server/app.ts';
import { config } from '../server/config.ts';

class CDP {
  id = 0; pending = new Map(); errors = [];
  constructor(ws) {
    this.ws = ws;
    ws.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id); clearTimeout(pending.timer);
        if (message.error) pending.reject(new Error(JSON.stringify(message.error))); else pending.resolve(message.result);
      }
      if (message.method === 'Runtime.exceptionThrown') this.errors.push(message.params.exceptionDetails.text + ' ' + JSON.stringify(message.params.exceptionDetails.exception));
    });
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP timeout: ${method} ${JSON.stringify(params).slice(0, 250)}`)); }, 30000);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  }
  async wait(expression, label = expression) {
    const until = Date.now() + 12000;
    while (Date.now() < until) {
      if (await this.evaluate(expression)) return;
      await delay(100);
    }
    throw new Error(`UI timeout: ${label}\n${await this.evaluate('document.body.innerText')}`);
  }
  async click(text) {
    await this.send('Page.bringToFront');
    await this.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().startsWith(${JSON.stringify(text)})); if (!b || b.disabled) throw Error('Button unavailable: ' + ${JSON.stringify(text)}); b.click(); })()`);
  }
  async screenshot(name, width, height) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    await delay(180);
    assert.ok(await this.evaluate(`document.documentElement.scrollWidth <= ${width} + 1`), `${name}: document wider than requested viewport`);
    assert.deepEqual(await this.evaluate(`[...document.querySelectorAll('button,select,.panel,.english-caption,.thai-caption')].filter(e => e.getClientRects().length && !e.closest('dialog:not([open])')).filter(e => {const r=e.getBoundingClientRect();return r.left < -1 || r.right > ${width}+1}).map(e => e.className || e.tagName)`), [], `${name}: controls or captions outside viewport`);
    const { cssContentSize } = await this.send('Page.getLayoutMetrics');
    const result = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.max(height, cssContentSize.height), scale: 1 } });
    await writeFile(path.resolve('.impeccable/review', `${name}.png`), Buffer.from(result.data, 'base64'));
  }
}

const fakeSpeech = `
window.__test = { runs: [], tracks: [], contexts: [], deny: '', pending: false };
window.confirm = () => true;
Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async () => {
  if (__test.deny) throw new DOMException('test', __test.deny);
  const track = { onended: null, stopped: false, stop() { this.stopped = true; } };
  __test.tracks.push(track); return { getTracks: () => [track] };
}});
window.AudioContext = class {
  constructor() { __test.contexts.push(this); this.closed = false; }
  resume() { return Promise.resolve(); }
  close() { this.closed = true; return Promise.resolve(); }
  createAnalyser() { return { fftSize: 256, getByteTimeDomainData(array) { array.fill(140); } }; }
  createMediaStreamSource() { return { connect() {} }; }
};
window.SpeechRecognition = class {
  start() { if (this.running) throw new DOMException('duplicate', 'InvalidStateError'); this.running = true; this.startedAt = Date.now(); __test.runs.push(this); setTimeout(() => this.onstart?.({}), 0); }
  stop() { this.running = false; setTimeout(() => this.onend?.({}), 0); }
  abort() { this.stop(); }
};
window.__result = (text, final, index = 0) => { const r = __test.runs.at(-1); const results = Array.from({length: index + 1}, () => ({0: {transcript: ''}, isFinal: true})); results[index] = {0: {transcript: text}, isFinal: final}; r.onresult({resultIndex: index, results}); };
`;

const browserPath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
assert.ok(existsSync(browserPath), 'Set CHROME_PATH to an installed Chrome/Edge executable');
const profile = await mkdtemp(path.join(os.tmpdir(), 'livebridge-browser-'));
await mkdir('.impeccable/review', { recursive: true });
const browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
const translator = { name: 'Browser test translator', official: true, translate: async (text) => `English: ${text}` };
const refinementControl = { fail: false };
const app = createApp({ config: { ...config, presenterAccessKey: 'browser-test', publicUrl: '', isProduction: false }, translator, refiner: { name: 'Gemini (test)', async refine(text) { await delay(80); if (refinementControl.fail) throw new Error('test failure'); return `Refined English: ${text}`; } }, clientDir: path.resolve('dist/client') });
const pages = [];
let passed = 0;
function pass(label) { passed++; console.log(`PASS ${passed}: ${label}`); }
try {
  await new Promise((resolve) => app.httpServer.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${app.httpServer.address().port}`;
  let port;
  for (let i = 0; i < 100; i++) {
    try { port = Number((await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); break; } catch { await delay(100); }
  }
  assert.ok(port, 'Chrome remote debugging startup');
  const page = async (url, inject = false) => {
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
    const c = new CDP(ws); pages.push(c);
    await c.send('Runtime.enable'); await c.send('Page.enable'); await c.send('Network.enable');
    if (inject) await c.send('Page.addScriptToEvaluateOnNewDocument', { source: fakeSpeech });
    await c.send('Page.navigate', { url });
    return c;
  };
  const presenter = await page(origin, true);
  await presenter.wait(`!!document.querySelector('input[type=password]')`);
  await presenter.evaluate(`(() => { const input = document.querySelector('input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, 'wrong'); input.dispatchEvent(new Event('input', {bubbles:true})); })()`);
  await presenter.click('เข้าใช้งาน');
  await presenter.wait(`document.body.innerText.includes('รหัสเข้าใช้งานไม่ถูกต้อง')`);
  await presenter.evaluate(`(() => { const input = document.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'browser-test'); input.dispatchEvent(new Event('input', {bubbles:true})); })()`);
  await presenter.click('เข้าใช้งาน');
  await presenter.wait(`document.body.innerText.includes('เริ่ม Session')`);
  pass('access gate rejects wrong key and accepts correct key');
  await presenter.click('เริ่ม Session');
  await presenter.wait(`document.body.innerText.includes('พร้อมนำเสนอ') && !!document.querySelector('.qr-frame img')`);
  const credentials = await presenter.evaluate(`JSON.parse(sessionStorage.getItem('livebridge.presenter'))`);
  const audience1 = await page(`${origin}/s/${credentials.sessionId}`);
  console.log('Checking first audience tab…');
  const audience2 = await page(`${origin}/s/${credentials.sessionId}`);
  for (const c of [audience1, audience2]) await c.wait(`document.body.innerText.includes('Connected') && document.body.innerText.includes('Waiting for Presenter')`);
  await presenter.wait(`document.querySelector('.session-details').innerText.includes('2 คน')`);
  pass('session creation, QR generation, two audience tabs, listener count');
  await presenter.evaluate(`__test.deny = 'NotAllowedError'`); await presenter.click('เปิดไมโครโฟน');
  await presenter.wait(`document.body.innerText.includes('ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน')`);
  await presenter.evaluate(`__test.deny = ''`); await presenter.click('เปิดไมโครโฟน');
  await presenter.wait(`document.querySelector('.mic-button').textContent.includes('กำลังฟัง')`);
  await presenter.wait(`document.querySelector('meter').value > 0`, 'RMS meter updates within its sampling interval');
  await presenter.evaluate(`__result('สวัสดีทุกคน', false)`);
  await audience1.wait(`document.body.innerText.includes('English: สวัสดีทุกคน')`);
  await audience1.screenshot('audience-interim-mobile', 390, 844);
  assert.ok(!await audience1.evaluate(`document.body.innerText.includes('Refined English:')`), 'interim is never refined');
  await presenter.evaluate(`__result('สวัสดีทุกคน ยินดีต้อนรับ', true)`);
  for (const c of [audience1, audience2]) await c.wait(`document.body.innerText.includes('English: สวัสดีทุกคน ยินดีต้อนรับ')`);
  assert.equal(await audience1.evaluate(`document.querySelectorAll('.audience-captions li').length`), 1);
  await audience1.wait(`document.body.innerText.includes('Refined English: สวัสดีทุกคน ยินดีต้อนรับ')`);
  await presenter.wait(`document.body.innerText.includes('AI Refine: Gemini (on)')`);
  pass('mic permission error, retry, RMS meter, interim → final without duplicate');
  await presenter.evaluate(`__result('ข้อความก่อนเริ่มรอบใหม่', false, 1); __test.runs.at(-1).stop()`);
  await presenter.wait(`__test.runs.length === 2`);
  await audience2.wait(`document.body.innerText.includes('English: ข้อความก่อนเริ่มรอบใหม่') && [...document.querySelectorAll('li')].every(x => !x.classList.contains('interim'))`);
  pass('automatic speech restart flushes pending interim as final');
  await presenter.send('Network.setBlockedURLs', { urls: ['*/socket.io/*'] });
  for (const s of app.io.sockets.sockets.values()) if (s.data.role === 'presenter') s.conn.close();
  await presenter.wait(`document.body.innerText.includes('Server: กำลังต่อใหม่')`);
  await presenter.evaluate(`__result('ข้อความสุดท้ายระหว่างเน็ตหลุด', true)`);
  await delay(350);
  await presenter.send('Network.setBlockedURLs', { urls: [] });
  await audience1.wait(`document.body.innerText.includes('English: ข้อความสุดท้ายระหว่างเน็ตหลุด')`);
  await presenter.wait(`document.body.innerText.includes('พร้อมนำเสนอ')`);
  pass('socket outage preserves final, rejoins, then replays queue');
  await audience1.click('Show Thai: On');
  assert.equal(await audience1.evaluate(`document.querySelectorAll('.thai-caption').length`), 0);
  await audience1.click('A+');
  await audience1.send('Page.reload');
  await audience1.wait(`document.body.innerText.includes('Show Thai: Off') && document.querySelectorAll('.audience-captions li').length === 3`);
  assert.equal(await audience1.evaluate(`localStorage.getItem('livebridge.font')`), '3');
  await presenter.click('แสดง QR เต็มจอ');
  await presenter.wait(`!!document.querySelector('dialog[open]')`);
  await presenter.click('ปิด QR');
  await presenter.click('คัดลอกลิงก์'); await presenter.wait(`document.body.innerText.includes('Copied')`);
  pass('caption preferences persist, QR dialog and copy link work');
  await presenter.screenshot('desktop', 1440, 1000);
  await presenter.screenshot('presenter-mobile', 390, 844);
  await audience2.screenshot('audience-desktop', 1440, 1000);
  await audience2.screenshot('mobile', 390, 844);
  await audience2.screenshot('audience-tablet', 768, 1024);
  pass('desktop 1440, mobile 390 and tablet 768: no horizontal overflow');
  await presenter.send('Page.reload');
  await presenter.wait(`document.body.innerText.includes('พร้อมนำเสนอ') && document.querySelectorAll('.segment-list li').length === 3`);
  assert.equal(await presenter.evaluate(`__test.runs.length`), 0);
  pass('refresh restores presenter session and transcript, microphone stays off');
  await presenter.click('เปิดไมโครโฟน');
  await presenter.wait(`__test.runs.length === 1`);
  await presenter.evaluate(`__test.runs.at(-1).onerror({error:'network'}); __test.runs.at(-1).stop()`);
  await presenter.wait(`document.body.innerText.includes('กำลังเชื่อมต่อบริการถอดเสียงใหม่')`);
  await presenter.wait(`__test.runs.length === 2`);
  assert.ok(await presenter.evaluate(`__test.runs[1].startedAt - __test.runs[0].startedAt >= 450`));
  await presenter.evaluate(`__test.runs.at(-1).onerror({error:'network'}); __test.runs.at(-1).stop()`);
  await presenter.wait(`__test.runs.length === 3`);
  assert.ok(await presenter.evaluate(`__test.runs[2].startedAt - __test.runs[1].startedAt >= 950`));
  pass('speech network failures restart with increasing 0.5s → 1s backoff');
  await presenter.evaluate(`__result('ก'.repeat(2100), false, 4)`);
  await audience2.wait(`!![...document.querySelectorAll('.thai-caption')].find(e => e.textContent === 'ก'.repeat(1000))`);
  await presenter.evaluate(`__result('ก'.repeat(1100), true, 4)`);
  await audience2.wait(`document.querySelectorAll('.audience-captions li').length === 5 && document.querySelectorAll('.audience-captions li.interim').length === 0`);
  assert.equal(await audience2.evaluate(`[...document.querySelectorAll('.thai-caption')].filter(e => /^ก+$/.test(e.textContent)).reduce((n,e) => n+e.textContent.length,0)`), 1100);
  pass('long final is split without truncation or abandoned interim chunks when speech text shrinks');
  refinementControl.fail = true;
  await presenter.evaluate(`__result('ทดสอบ Gemini ล้มเหลว', true)`);
  await presenter.wait(`document.body.innerText.includes('AI Refine: Gemini (error)')`);
  await audience2.wait(`document.body.innerText.includes('English: ทดสอบ Gemini ล้มเหลว')`);
  assert.ok(!await audience2.evaluate(`document.body.innerText.includes('Gemini ขัดข้อง')`));
  refinementControl.fail = false;
  await presenter.evaluate(`__result('กลับมาขัดเกลาได้', true, 1)`);
  await audience2.wait(`document.body.innerText.includes('Refined English: กลับมาขัดเกลาได้')`);
  await presenter.wait(`document.body.innerText.includes('AI Refine: Gemini (on)')`);
  pass('AI refinement replaces finals; failure keeps fast result, reports only to presenter, and recovers');
  await presenter.evaluate(`__test.tracks.at(-1).onended()`);
  await presenter.wait(`document.body.innerText.includes('ไมโครโฟนถูกถอด')`);
  assert.ok(await presenter.evaluate(`__test.tracks.every(t => t.stopped) && __test.contexts.every(c => c.closed)`));
  pass('unplugging microphone releases tracks and AudioContext, reports a recoverable error');
  for (const [name, message] of [['NotFoundError', 'ไม่พบไมโครโฟน'], ['NotReadableError', 'ไมโครโฟนถูกโปรแกรมอื่นใช้อยู่']]) {
    await presenter.evaluate(`__test.deny = ${JSON.stringify(name)}`);
    await presenter.click('เปิดไมโครโฟน');
    await presenter.wait(`document.body.innerText.includes(${JSON.stringify(message)})`);
  }
  await presenter.evaluate(`__test.deny = ''; window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined`);
  await presenter.click('เปิดไมโครโฟน');
  await presenter.wait(`document.body.innerText.includes('ใช้ Chrome หรือ Edge บนคอมพิวเตอร์')`);
  pass('missing/busy microphone and unsupported browser display clear recovery messages');
  await presenter.screenshot('presenter-error-mobile', 390, 844);
  await presenter.click('ล้างข้อความ');
  for (const c of [audience1, audience2]) await c.wait(`document.querySelectorAll('.audience-captions li').length === 0`);
  pass('clear transcript empties both audience screens');
  await presenter.click('จบ Session');
  for (const c of [audience1, audience2]) await c.wait(`document.body.innerText.includes('The presenter has ended this session')`);
  const invalid = await page(`${origin}/s/bad`);
  await invalid.wait(`document.body.innerText.includes('Session not found — please scan the QR code again')`);
  const malformed = await page(`${origin}/s/%`);
  await malformed.wait(`document.body.innerText.includes('Session not found — please scan the QR code again')`);
  pass('end session notifies both audience screens, invalid QR shows English error');
  for (const c of pages) assert.deepEqual(c.errors, [], 'browser uncaught errors');
  console.log(`Browser checks: ${passed} passed; 0 uncaught errors. Speech/audio simulated only in test.`);
} finally {
  for (const c of pages) c.ws.close();
  await app.close(); browser.kill();
  await delay(800);
  try { await rm(profile, { recursive: true, force: true }); } catch { /* Chrome may still be releasing its isolated temporary profile. */ }
}
