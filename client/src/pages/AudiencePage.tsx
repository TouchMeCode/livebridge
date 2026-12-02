import { useEffect, useRef, useState } from 'react';
import { DEFAULT_TARGET, TARGET_LANGUAGES, type AckResult, type SessionSnapshot, type SessionStatePayload } from '../../../shared/protocol';
import { createSocket, emitWithTimeout, type AppSocket } from '../lib/socket';
import { useSegments } from '../lib/useSegments';

function preference(key: string, fallback: string) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
function save(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* Optional preference. */ } }
const FONT_SIZES = [22, 28, 34, 42, 52, 64];
const SESSION_ERRORS: Record<string, string> = {
  INVALID_SESSION: 'Session not found — please scan the QR code again',
  SESSION_NOT_FOUND: 'Session not found — please scan the QR code again',
  SESSION_ENDED: 'The presenter has ended this session',
  SESSION_EXPIRED: 'This session has expired — please ask the presenter for a new QR code',
};

export function AudiencePage({ sessionId }: { sessionId: string }) {
  const socket = useRef<AppSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [state, setState] = useState<SessionStatePayload | null>(null);
  const [error, setError] = useState('');
  const [terminal, setTerminal] = useState(false);
  const [lang, setLang] = useState(DEFAULT_TARGET);
  const langRef = useRef(lang);
  langRef.current = lang;
  const [showThai, setShowThai] = useState(() => preference('livebridge.showThai', 'true') !== 'false');
  const [font, setFont] = useState(() => {
    const saved = Number(preference('livebridge.font', '2'));
    return Number.isInteger(saved) && saved >= 0 && saved < FONT_SIZES.length ? saved : 2;
  });
  const { segments, reset, upsert } = useSegments();
  useEffect(() => {
    document.documentElement.lang = 'en';
    return () => { document.documentElement.lang = 'th'; };
  }, []);
  useEffect(() => {
    const s = createSocket(); socket.current = s;
    let version = 0;
    let ended = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const join = async () => {
      if (ended || !s.connected) return;
      const current = ++version;
      try {
        const result = await emitWithTimeout<AckResult<SessionSnapshot>>(s, 8000, (client, ack) => client.emit('audience:join', { sessionId, lang: langRef.current }, ack));
        if (current !== version || !s.connected) return;
        if (!result.ok) {
          const message = SESSION_ERRORS[result.error];
          if (message) { ended = true; setTerminal(true); setError(message); setConnected(false); s.disconnect(); }
          else { setError('Could not join. Retrying…'); retry = setTimeout(() => void join(), 2000); }
          return;
        }
        reset(result.data.segments); setState(result.data); setConnected(true); setError('');
      } catch { if (current === version && s.connected) retry = setTimeout(() => void join(), 2000); }
    };
    s.on('connect', () => void join());
    s.on('disconnect', () => { version++; setConnected(false); });
    s.on('segment', upsert);
    s.on('cleared', () => reset());
    s.on('session:state', setState);
    s.on('session:ended', ({ reason }) => {
      ended = true; version++; setTerminal(true); setError(SESSION_ERRORS[reason === 'expired' ? 'SESSION_EXPIRED' : 'SESSION_ENDED']); setConnected(false); s.disconnect();
    });
    return () => { version++; ended = true; if (retry) clearTimeout(retry); s.disconnect(); socket.current = null; };
  }, [sessionId, reset, upsert]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update); window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      if (cancelled || terminal || document.visibilityState !== 'visible' || !navigator.wakeLock || lock) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (cancelled) { await next.release(); return; }
        lock = next;
        next.addEventListener('release', () => { if (lock === next) lock = null; });
      } catch { /* Battery saver and unsupported devices can refuse without breaking captions. */ }
    };
    void acquire(); document.addEventListener('visibilitychange', acquire);
    return () => { cancelled = true; document.removeEventListener('visibilitychange', acquire); void lock?.release().catch(() => {}); };
  }, [terminal]);
  function changeFont(next: number) { setFont(next); save('livebridge.font', String(next)); }
  function changeLang(next: string) {
    if (!socket.current?.connected || !connected) return;
    socket.current.emit('audience:lang', { lang: next }, (ack) => {
      if (ack.ok) { setLang(next); setError(''); } else setError('Language unavailable. Please select English.');
    });
  }
  const live = connected && online && state?.presenterConnected && state.live;
  return <main className="audience-shell" lang="en">
    <header className="brand-header"><div><span className="brand">LIVEBRIDGE<span className="brand-dot" /></span><p>Live translation · Thai to English</p></div><span className={`pill ${connected && online ? 'good' : ''}`} role="status">{online ? connected ? 'Connected' : 'Reconnecting…' : 'Disconnected'}</span></header>
    {terminal ? <section className="audience-ended"><h1>{error}</h1><p>You can close this page, or scan a new QR code to join another session.</p></section> : <>
      <div className="audience-toolbar"><div className={`live-label ${live ? 'is-live' : ''}`} role="status"><span />{live ? 'Live' : 'Waiting for Presenter'}</div><div className="audience-options"><button aria-pressed={showThai} onClick={() => { setShowThai(!showThai); save('livebridge.showThai', String(!showThai)); }}>Show Thai: {showThai ? 'On' : 'Off'}</button><div className="font-controls" role="group" aria-label="Caption size"><button aria-label="Decrease caption size" disabled={font === 0} onClick={() => changeFont(font - 1)}>A−</button><button aria-label="Increase caption size" disabled={font === FONT_SIZES.length - 1} onClick={() => changeFont(font + 1)}>A+</button></div><label className="sr-only" htmlFor="audience-language">Translation language</label><select id="audience-language" value={lang} disabled={!connected} onChange={(event) => changeLang(event.target.value)}>{TARGET_LANGUAGES.map((item) => <option key={item.code} value={item.code} disabled={!item.available}>{item.label}{!item.available ? ' (Coming soon)' : ''}</option>)}</select></div></div>
      {!online && <div className="alert" role="status">You are offline. Captions will update automatically when you reconnect.</div>}
      {error && <p className="alert" role="alert">{error}</p>}
      {segments.length === 0 ? <section className="audience-waiting"><div className="waiting-line" /><h1>{live ? 'Listening to the presenter…' : 'Your live captions will appear here'}</h1><p>{live ? 'The English translation will arrive shortly.' : 'Keep this page open. There is nothing else to do.'}</p></section> : <ol className="audience-captions" style={{ '--caption-size': `${FONT_SIZES[font]}px` } as React.CSSProperties}>{segments.map((segment, index) => <li key={segment.id} className={`${segment.final ? '' : 'interim'} ${index === 0 ? 'latest-caption' : ''}`}><p className="caption-text english-caption">{segment.translations[lang] || (segment.translationFailed?.[lang] ? 'Translation unavailable' : 'Translating…')}</p>{showThai && <p className="caption-text thai-caption" lang="th">{segment.source}</p>}</li>)}</ol>}
      <footer className="audience-footer">{sessionId} · Newest captions first</footer>
    </>}
  </main>;
}
