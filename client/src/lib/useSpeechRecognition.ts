import { useCallback, useEffect, useRef, useState } from 'react';

export type SpeechStatus = 'off' | 'starting' | 'listening' | 'reconnecting' | 'error' | 'unsupported';

export function useSpeechRecognition({ lang, onSegment }: {
  lang: string;
  onSegment: (segmentId: string, text: string, isFinal: boolean) => void;
}) {
  const [status, setStatus] = useState<SpeechStatus>('off');
  const [error, setError] = useState('');
  const [level, setLevel] = useState(0);
  const callback = useRef(onSegment);
  const language = useRef(lang);
  callback.current = onSegment;
  language.current = lang;
  const wanted = useRef(false);
  const generation = useRef(0);
  const rec = useRef<SpeechRecognition | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const meter = useRef<ReturnType<typeof setInterval> | null>(null);
  const restart = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef(new Map<string, string>());
  const counter = useRef(0);
  const backoff = useRef(500);

  const flush = useCallback(() => {
    for (const [id, text] of pending.current) callback.current(id, text, true);
    pending.current.clear();
  }, []);

  const release = useCallback(() => {
    if (restart.current) clearTimeout(restart.current);
    restart.current = null;
    if (meter.current) clearInterval(meter.current);
    meter.current = null;
    for (const track of stream.current?.getTracks() ?? []) {
      track.onended = null;
      track.stop();
    }
    stream.current = null;
    if (audio.current) void audio.current.close().catch(() => {});
    audio.current = null;
    setLevel(0);
  }, []);

  const stop = useCallback(() => {
    wanted.current = false;
    generation.current++;
    // abort can discard the last interim, so publish our saved copy first.
    flush();
    const current = rec.current;
    rec.current = null;
    if (current) {
      current.onend = current.onresult = current.onerror = current.onstart = null;
      current.abort();
    }
    release();
    setStatus('off');
  }, [flush, release]);

  const start = useCallback(async () => {
    if (wanted.current) return;
    const Constructor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Constructor) {
      setStatus('unsupported');
      setError('ใช้ Chrome หรือ Edge บนคอมพิวเตอร์');
      return;
    }
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setError('ไมโครโฟนต้องใช้ HTTPS หรือ localhost กรุณาเปิด URL ที่ปลอดภัย');
      return;
    }
    wanted.current = true;
    const attempt = ++generation.current;
    setStatus('starting');
    setError('');
    const fail = (message: string) => {
      stop();
      setStatus('error');
      setError(message);
    };
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!wanted.current || attempt !== generation.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      for (const track of media.getTracks()) {
        track.onended = () => fail('ไมโครโฟนถูกถอดหรือหยุดทำงาน กรุณาต่อไมค์แล้วเปิดใหม่');
      }
      const context = new AudioContext();
      audio.current = context;
      await context.resume();
      if (!wanted.current || attempt !== generation.current) return;
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      context.createMediaStreamSource(media).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      meter.current = setInterval(() => {
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
        setLevel(Math.min(1, Math.sqrt(sum / samples.length) * 4));
      }, 100);

      const begin = () => {
        if (!wanted.current || rec.current) return;
        const recognizer = new Constructor();
        rec.current = recognizer;
        recognizer.lang = language.current;
        recognizer.continuous = true;
        recognizer.interimResults = true;
        const runId = `${Date.now().toString(36)}-${++counter.current}`;
        let network = false;
        recognizer.onstart = () => { setStatus('listening'); if (!network) setError(''); };
        recognizer.onresult = (event) => {
          backoff.current = 500;
          setError('');
          setStatus('listening');
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            const text = result[0].transcript.trim();
            const id = `${runId}-${i}`;
            if (result.isFinal) pending.current.delete(id);
            else pending.current.set(id, text);
            if (text) callback.current(id, text, result.isFinal);
          }
        };
        recognizer.onerror = (event) => {
          if (event.error === 'no-speech' || event.error === 'aborted') return;
          if (event.error === 'network') {
            network = true;
            setStatus('reconnecting');
            setError('กำลังเชื่อมต่อบริการถอดเสียงใหม่');
            return;
          }
          const messages: Record<string, string> = {
            'not-allowed': 'ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน กดไอคอนข้างที่อยู่เว็บ แล้วเลือก Microphone → Allow',
            'service-not-allowed': 'บริการถอดเสียงไม่ได้รับอนุญาต กรุณาตรวจสิทธิ์ใน Chrome หรือ Edge',
            'audio-capture': 'ไม่พบไมโครโฟนหรือไมโครโฟนใช้งานไม่ได้',
            'language-not-supported': 'บริการถอดเสียงไม่รองรับภาษาที่เลือก',
          };
          fail(messages[event.error] ?? 'บริการถอดเสียงผิดพลาด กรุณาปิดแล้วเปิดไมค์ใหม่');
        };
        recognizer.onend = () => {
          rec.current = null;
          flush();
          if (!wanted.current) return;
          setStatus('reconnecting');
          const delay = network ? backoff.current : 100;
          if (network) backoff.current = Math.min(5000, backoff.current * 2);
          restart.current = setTimeout(begin, delay);
        };
        try { recognizer.start(); }
        catch { fail('เริ่มถอดเสียงไม่ได้ กรุณาปิดแล้วเปิดไมค์ใหม่'); }
      };
      backoff.current = 500;
      begin();
    } catch (cause) {
      if (attempt !== generation.current) return;
      const name = cause instanceof Error ? cause.name : '';
      const messages: Record<string, string> = {
        NotAllowedError: 'ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน กดไอคอนแม่กุญแจข้างที่อยู่เว็บ แล้วเลือก Microphone → Allow',
        SecurityError: 'ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน กดไอคอนแม่กุญแจข้างที่อยู่เว็บ แล้วเลือก Microphone → Allow',
        NotFoundError: 'ไม่พบไมโครโฟน กรุณาต่อไมโครโฟนก่อน',
        OverconstrainedError: 'ไม่พบไมโครโฟนที่ใช้งานได้',
        NotReadableError: 'ไมโครโฟนถูกโปรแกรมอื่นใช้อยู่ กรุณาปิดโปรแกรมนั้นแล้วลองใหม่',
      };
      fail(messages[name] ?? 'เปิดไมโครโฟนไม่ได้ กรุณาตรวจอุปกรณ์แล้วลองใหม่');
    }
  }, [flush, stop]);

  useEffect(() => {
    if (wanted.current && rec.current) rec.current.stop();
  }, [lang]);
  useEffect(() => () => { stop(); }, [stop]);
  return { status, error, level, start, stop };
}
