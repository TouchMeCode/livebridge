import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { DEFAULT_SOURCE, DEFAULT_TARGET, LIMITS, SOURCE_LANGUAGES, TARGET_LANGUAGES, type AckResult, type CreateSessionResponse, type PublicConfig, type SessionSnapshot, type TranslationStatus, type RefinementStatus } from '../../../shared/protocol';
import { createSocket, emitWithTimeout, type AppSocket } from '../lib/socket';
import { useSegments } from '../lib/useSegments';
import { useSpeechRecognition } from '../lib/useSpeechRecognition';
import { SpeechOutbox } from '../lib/speechOutbox';

const SESSION_KEY = 'livebridge.presenter';
const ACCESS_KEY = 'livebridge.access';
function savedSession(): CreateSessionResponse | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null');
    if (value && typeof value.sessionId === 'string' && typeof value.presenterToken === 'string' && typeof value.expiresAt === 'number') return value;
  } catch { /* A damaged or unavailable storage must not prevent opening the page. */ }
  return null;
}
function readAccess() { try { return sessionStorage.getItem(ACCESS_KEY) ?? ''; } catch { return ''; } }
function persist(key: string, value: string | null) {
  try { if (value === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, value); }
  catch { /* The active tab still works when storage is unavailable. */ }
}
async function request<T>(path: string, key = '', method = 'POST'): Promise<T> {
  const response = await fetch(path, { method, headers: { 'x-access-key': key }, signal: AbortSignal.timeout(12000) });
  const body = await response.json();
  if (!response.ok) throw new Error(body.message ?? 'ติดต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่');
  return body as T;
}

export function PresenterPage() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [session, setSession] = useState(savedSession);
  const active = useRef(session);
  const socket = useRef<AppSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [joined, setJoined] = useState(false);
  const joinedRef = useRef(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [access, setAccess] = useState(readAccess);
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [source, setSource] = useState(DEFAULT_SOURCE);
  const [target, setTarget] = useState(DEFAULT_TARGET);
  const preferences = useRef({ sourceLang: source, targetLang: target, live: false });
  preferences.current.sourceLang = source;
  preferences.current.targetLang = target;
  const [liveInput, setLiveInput] = useState('');
  const [count, setCount] = useState(0);
  const [translation, setTranslation] = useState<TranslationStatus | null>(null);
  const [refinement, setRefinement] = useState<RefinementStatus | null>(null);
  const [qr, setQr] = useState('');
  const [qrOpen, setQrOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement | null>(null);
  const [copied, setCopied] = useState(false);
  const { segments, upsert, reset } = useSegments();
  const outbox = useRef<SpeechOutbox | null>(null);
  if (!outbox.current) outbox.current = new SpeechOutbox((message) => {
    if (socket.current?.connected && joinedRef.current) socket.current.emit('presenter:speech', message);
  });
  const speech = useSpeechRecognition({ lang: source, onSegment: (segmentId, text, isFinal) => {
    setLiveInput(text);
    if (!active.current) return;
    // Only the first chunk is previewed remotely; the local Live input shows the whole interim.
    // Final chunks preserve the full sentence without leaving abandoned interim chunks behind.
    const parts = isFinal ? Math.ceil(text.length / LIMITS.maxTextLength) : 1;
    for (let part = 0; part < parts; part++) {
      outbox.current!.accept({ segmentId: `${segmentId}-${part}`, text: text.slice(part * LIMITS.maxTextLength, (part + 1) * LIMITS.maxTextLength), isFinal });
    }
  } });
  const stopRef = useRef(speech.stop);
  stopRef.current = speech.stop;
  preferences.current.live = speech.status === 'listening' || speech.status === 'reconnecting';

  const forget = useCallback((message: string) => {
    joinedRef.current = false;
    outbox.current!.setJoined(false);
    stopRef.current();
    outbox.current!.clear();
    active.current = null;
    setSession(null);
    setJoined(false);
    setCount(0);
    setLiveInput('');
    persist(SESSION_KEY, null);
    setNotice(message);
  }, []);

  const join = useRef<() => void>(() => {});
  useEffect(() => {
    const s = createSocket();
    socket.current = s;
    let version = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const joinCurrent = async () => {
      const credentials = active.current;
      if (!credentials || !s.connected) return;
      const current = ++version;
      try {
        const result = await emitWithTimeout<AckResult<SessionSnapshot>>(s, 8000, (client, ack) => client.emit('presenter:join', { sessionId: credentials.sessionId, token: credentials.presenterToken }, ack));
        if (current !== version || !s.connected || active.current !== credentials) return;
        if (!result.ok) {
          if (['SESSION_ENDED', 'SESSION_EXPIRED', 'SESSION_NOT_FOUND', 'INVALID_SESSION', 'UNAUTHORIZED'].includes(result.error)) forget('Session ใช้งานไม่ได้หรือหมดอายุ กรุณาเริ่ม Session ใหม่');
          else { setNotice(result.message); retry = setTimeout(joinCurrent, 2000); }
          return;
        }
        reset(result.data.segments);
        setRefinement(result.data.refinementStatus ?? null);
        for (const segment of result.data.segments) if (segment.final) outbox.current!.acknowledge(segment.id);
        joinedRef.current = true;
        setJoined(true);
        outbox.current!.setJoined(true);
        s.emit('presenter:config', { sourceLang: preferences.current.sourceLang, targetLang: preferences.current.targetLang }, (ack) => { if (!ack.ok) setNotice(ack.message); });
        s.emit('presenter:live', { live: preferences.current.live });
      } catch {
        if (current === version && s.connected) {
          setNotice('เข้าร่วม Session ยังไม่สำเร็จ กำลังลองใหม่');
          retry = setTimeout(joinCurrent, 2000);
        }
      }
    };
    join.current = () => { if (retry) clearTimeout(retry); void joinCurrent(); };
    s.on('connect', () => { setConnected(true); join.current(); });
    s.on('disconnect', () => { version++; joinedRef.current = false; setConnected(false); setJoined(false); outbox.current!.setJoined(false); });
    s.on('segment', (segment) => { if (segment.final) outbox.current!.acknowledge(segment.id); upsert(segment); });
    s.on('cleared', () => { outbox.current!.clear(); reset(); setLiveInput(''); });
    s.on('audience:count', setCount);
    s.on('translation:status', setTranslation);
    s.on('refiner:status', setRefinement);
    s.on('presenter:replaced', () => { version++; forget('Session ถูกเปิดในแท็บอื่น'); });
    s.on('session:ended', ({ reason }) => { version++; forget(reason === 'expired' ? 'Session หมดอายุแล้ว' : 'จบ Session แล้ว'); });
    const pump = setInterval(() => outbox.current!.pump(), 100);
    return () => { version++; if (retry) clearTimeout(retry); clearInterval(pump); s.disconnect(); socket.current = null; joinedRef.current = false; outbox.current!.setJoined(false); };
  }, [forget, reset, upsert]);

  const checkTranslation = useCallback(async (key: string) => {
    try {
      const result = await request<{ok: boolean; provider: string; message?: string}>('/api/translate/check', key);
      setTranslation({ ...result, message: result.message ?? 'พร้อมใช้งาน', at: Date.now() });
    } catch (error) { setTranslation({ ok: false, provider: '', message: error instanceof Error ? error.message : 'ตรวจการแปลไม่สำเร็จ', at: Date.now() }); }
  }, []);
  const loadConfig = useCallback(async () => {
    try {
      const value = await request<PublicConfig>('/api/config', '', 'GET');
      setConfig(value);
      const key = readAccess();
      if (!value.requiresAccessKey) { setAuthorized(true); void checkTranslation(key); }
      else if (key) {
        try { await request('/api/access/check', key); setAuthorized(true); void checkTranslation(key); }
        catch { setAuthorized(false); setNotice('กรุณาตรวจรหัสเข้าใช้งานอีกครั้ง'); }
      }
    } catch { setNotice('โหลดการตั้งค่าไม่ได้ ตรวจเซิร์ฟเวอร์แล้วกดลองใหม่'); }
  }, [checkTranslation]);
  useEffect(() => { void loadConfig(); }, [loadConfig]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update); window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  useEffect(() => {
    if (joinedRef.current && socket.current?.connected) socket.current.emit('presenter:live', { live: preferences.current.live });
  }, [speech.status]);
  const joinUrl = session ? `${config?.publicUrl || location.origin}/s/${session.sessionId}` : '';
  useEffect(() => {
    let cancelled = false;
    setQr('');
    if (joinUrl) QRCode.toDataURL(joinUrl, { width: 640, margin: 3, errorCorrectionLevel: 'M' }).then((data) => { if (!cancelled) setQr(data); }).catch(() => setNotice('สร้าง QR ไม่สำเร็จ กรุณาใช้ลิงก์เข้าร่วม'));
    return () => { cancelled = true; };
  }, [joinUrl]);
  useEffect(() => { if (qrOpen) dialog.current?.showModal(); else dialog.current?.close(); }, [qrOpen]);
  let privateHost = false;
  if (joinUrl) privateHost = /^(localhost$|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(new URL(joinUrl).hostname);

  async function unlock(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setNotice('');
    try { await request('/api/access/check', access); persist(ACCESS_KEY, access); setAuthorized(true); void checkTranslation(access); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'ตรวจรหัสไม่สำเร็จ'); }
    finally { setBusy(false); }
  }
  async function startSession() {
    setBusy(true); setNotice('');
    try {
      const credentials = await request<CreateSessionResponse>('/api/sessions', access);
      active.current = credentials; setSession(credentials); persist(SESSION_KEY, JSON.stringify(credentials));
      outbox.current!.clear(); setRefinement(null); reset(); setLiveInput('');
      if (!socket.current?.connected) socket.current?.connect();
      else join.current();
    } catch (error) { setNotice(error instanceof Error ? error.message : 'สร้าง Session ไม่สำเร็จ'); }
    finally { setBusy(false); }
  }
  async function action(kind: 'clear' | 'end') {
    const s = socket.current;
    if (!s?.connected || !joinedRef.current || !confirm(kind === 'end' ? 'จบ Session และแจ้งผู้ฟังทุกคน?' : 'ล้างข้อความทั้งหมดของ Session นี้?')) return;
    setBusy(true);
    speech.stop();
    // Closing the microphone flushes interim results before the destructive action.
    if (kind === 'clear') outbox.current!.clear();
    try {
      if (kind === 'end') {
        const deadline = Date.now() + 8000;
        while (outbox.current!.size > 0 && s.connected && joinedRef.current && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 100));
        if (outbox.current!.size > 0 || !s.connected || !joinedRef.current) throw new Error('finals pending');
      }
      const result = await emitWithTimeout<AckResult>(s, 8000, (client, ack) => { if (kind === 'end') client.emit('presenter:end', ack); else client.emit('presenter:clear', ack); });
      if (!result.ok) throw new Error(result.message);
      if (kind === 'end') forget('จบ Session แล้ว'); else { reset(); setLiveInput(''); }
    } catch { setNotice('ยังไม่ได้รับการยืนยันจากเซิร์ฟเวอร์ กรุณาต่อใหม่แล้วลองอีกครั้ง'); }
    finally { setBusy(false); }
  }
  function changeLanguage(nextSource: string, nextTarget: string) {
    setSource(nextSource); setTarget(nextTarget);
    if (socket.current?.connected && joinedRef.current) socket.current.emit('presenter:config', { sourceLang: nextSource, targetLang: nextTarget }, (ack) => { if (!ack.ok) setNotice(ack.message); });
  }
  async function copyLink() {
    try {
      try { await navigator.clipboard.writeText(joinUrl); }
      catch {
        const field = document.createElement('textarea'); field.value = joinUrl; document.body.append(field); field.select();
        const ok = document.execCommand('copy'); field.remove(); if (!ok) throw new Error('copy');
      }
      setCopied(true); setTimeout(() => setCopied(false), 2500);
    } catch { setNotice('คัดลอกอัตโนมัติไม่ได้ กรุณาเลือกลิงก์ที่แสดงแล้วคัดลอก'); }
  }
  const micActive = ['starting', 'listening', 'reconnecting'].includes(speech.status);
  const speechLabel = { off: 'หยุด', starting: 'ขอสิทธิ์ไมค์…', listening: 'กำลังฟัง', reconnecting: 'กำลังต่อใหม่…', error: 'ขัดข้อง', unsupported: 'ไม่รองรับ' }[speech.status];
  const refineState = refinement?.state ?? (config?.refinerName ? 'on' : 'off');
  return <main className="presenter-shell">
    <header className="brand-header"><div><a className="brand" href="/">LIVEBRIDGE<span className="brand-dot" /></a><p>Breaking Language Barriers in Real Time.</p></div><span className="header-role">ศูนย์ควบคุมผู้พูด</span></header>
    {!online && <div className="alert danger" role="alert">อินเทอร์เน็ตหลุด ข้อความ final จะรอส่งเมื่อเชื่อมต่อกลับ กรุณาเปิดหน้านี้ไว้</div>}
    {notice && <div className="alert" role="status">{notice}</div>}
    {!config ? <section className="panel gate"><h1>เตรียมระบบนำเสนอ</h1><p>กำลังโหลดการตั้งค่าเซิร์ฟเวอร์</p><button onClick={() => void loadConfig()}>ลองใหม่</button></section> : !authorized ? <form className="panel gate" onSubmit={unlock}><h1>เข้าสู่หน้าควบคุม</h1><p>ใส่รหัสผู้พูดเพื่อเริ่มนำเสนอ</p><label>รหัสเข้าใช้งาน<input type="password" autoComplete="current-password" value={access} onChange={(event) => setAccess(event.target.value)} required /></label><button className="primary" disabled={busy}>{busy ? 'กำลังตรวจสอบ…' : 'เข้าใช้งาน'}</button></form> : <>
      <div className="status-strip" aria-label="สถานะระบบ"><span className={`pill ${connected ? 'good' : ''}`}>Server: {connected ? 'เชื่อมต่อแล้ว' : 'กำลังต่อใหม่'}</span><span className={`pill ${micActive ? 'good' : ''}`}>Microphone: {micActive ? 'เปิด' : speech.status === 'error' ? 'ขัดข้อง' : 'ปิด'}</span><span className="pill">Speech: {speechLabel}</span><span className={`pill ${translation?.ok ? 'good' : ''}`} title={translation?.message}>Translation: {translation ? translation.ok ? 'พร้อม' : 'ขัดข้อง' : 'กำลังตรวจ…'} · {translation?.provider || config.translationProvider}</span></div>
      <div className="status-strip"><span className={`pill ${refineState === 'on' ? 'good' : ''}`} title={refinement?.message}>AI Refine: Gemini ({refineState})</span>{refineState === 'error' && <span className="error-text" role="status">Gemini ขัดข้อง ยังใช้คำแปลชั้นเร็วได้</span>}</div>
      <div className="control-layout"><div className="main-column">
        <section className="panel controls"><div className="section-heading"><div><h1>พร้อมส่งเสียงของคุณ</h1><p>{session ? `Session ${session.sessionId} · ${joined ? 'พร้อมนำเสนอ' : 'กำลังเข้าร่วม…'}` : 'เริ่ม Session แล้วเปิดไมค์เพื่อแปลภาษาไทยเป็นอังกฤษ'}</p></div>{!session ? <button className="primary" onClick={() => void startSession()} disabled={busy || !connected}>เริ่ม Session</button> : <button className="danger-button" onClick={() => void action('end')} disabled={!joined || busy}>จบ Session</button>}</div>
          <div className="language-row"><label>ภาษาที่พูด<select value={source} onChange={(event) => changeLanguage(event.target.value, target)}>{SOURCE_LANGUAGES.map((item) => <option key={item.speechCode} value={item.speechCode} disabled={!item.available}>{item.label}{!item.available ? ' (Coming soon)' : ''}</option>)}</select></label><span className="language-arrow" aria-hidden="true">→</span><label>ภาษาคำบรรยาย<select value={target} onChange={(event) => changeLanguage(source, event.target.value)}>{TARGET_LANGUAGES.map((item) => <option key={item.code} value={item.code} disabled={!item.available}>{item.label}{!item.available ? ' (Coming soon)' : ''}</option>)}</select></label></div>
          <button className={`mic-button ${micActive ? 'recording' : ''}`} disabled={!session || !joined || busy} onClick={() => micActive ? speech.stop() : void speech.start()}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg>{micActive ? 'ปิดไมโครโฟน' : 'เปิดไมโครโฟน'}<span>{micActive ? speechLabel : 'Mic off'}</span></button>
          <meter aria-label="ระดับเสียงไมโครโฟน" min={0} max={1} value={speech.level} className="level-meter" />
          {speech.error && <p className="error-text" role="alert">{speech.error}</p>}
          {translation && !translation.ok && <div className="error-text">{translation.message} <button onClick={() => void checkTranslation(access)}>ตรวจการแปลอีกครั้ง</button></div>}
          <div className="live-input"><h2>Live input</h2><p className="caption-text" lang="th">{liveInput || 'ข้อความที่คุณพูดจะแสดงที่นี่ทันที'}</p></div>
        </section>
        <section className="panel transcript"><div className="section-heading"><h2>ข้อความและคำแปล</h2><button disabled={!joined || busy || segments.length === 0} onClick={() => void action('clear')}>ล้างข้อความ</button></div>{segments.length === 0 ? <div className="empty-state"><h3>พื้นที่สำหรับเรื่องราวของคุณ</h3><p>คำพูดภาษาไทยและคำแปลภาษาอังกฤษจะเรียงจากล่าสุดที่นี่</p></div> : <ol className="segment-list">{segments.map((segment) => <li key={segment.id} className={segment.final ? '' : 'interim'}><p className="source-text caption-text" lang="th">{segment.source}</p><p className="translation-text caption-text" lang="en">{segment.translations[target] || (segment.translationFailed?.[target] ? 'แปลไม่สำเร็จ' : 'กำลังแปล…')}</p></li>)}</ol>}</section>
      </div><aside className="panel audience-share"><h2>เชิญผู้ฟังเข้าร่วม</h2><p>สแกน QR เพื่ออ่านคำบรรยายสด</p>{session ? <><div className="qr-frame">{qr ? <img src={qr} alt="QR Code สำหรับเข้าร่วม Session" width="280" height="280" /> : <p>กำลังสร้าง QR…</p>}</div><a className="join-link" href={joinUrl} target="_blank" rel="noreferrer">{joinUrl}</a>{privateHost && <p className="error-text">URL นี้เป็นเครือข่ายภายใน มือถือจากภายนอกเข้าไม่ได้ กรุณาใช้ Public URL หรือ Tunnel</p>}<div className="share-buttons"><button disabled={!qr} onClick={() => setQrOpen(true)}>แสดง QR เต็มจอ</button><button onClick={() => void copyLink()}>{copied ? 'Copied' : 'คัดลอกลิงก์'}</button></div><dl className="session-details"><div><dt>ผู้ฟังที่เชื่อมต่อ</dt><dd>{count} คน</dd></div><div><dt>หมดอายุ</dt><dd>{new Date(session.expiresAt).toLocaleString('th-TH')}</dd></div></dl></> : <div className="empty-qr">QR จะแสดงเมื่อเริ่ม Session</div>}</aside></div>
      {config.warnings.length > 0 && <details className="config-warnings"><summary>คำแนะนำการตั้งค่า ({config.warnings.length})</summary>{config.warnings.map((warning) => <p key={warning}>{warning}</p>)}</details>}
    </>}
    <dialog ref={dialog} className="qr-dialog" onCancel={() => setQrOpen(false)} onClose={() => setQrOpen(false)}><button className="close-qr" onClick={() => setQrOpen(false)}>ปิด QR</button><h2>LIVEBRIDGE</h2><p>Scan to join live captions</p>{qr && <img src={qr} alt="QR Code สำหรับผู้ฟัง" />}<p className="join-link">{joinUrl}</p></dialog>
  </main>;
}
