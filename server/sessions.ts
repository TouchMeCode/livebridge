import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import {
  DEFAULT_SOURCE,
  DEFAULT_TARGET,
  LIMITS,
  SEGMENT_ID_PATTERN,
  SESSION_ID_ALPHABET,
  SESSION_ID_LENGTH,
  SESSION_ID_PATTERN,
  SOURCE_LANGUAGES,
  isSourceLanguage,
  isTargetLanguage,
  type EndReason,
  type ErrorCode,
  type Segment,
  type SessionSnapshot,
  type SessionStatePayload,
  type TranslationStatus,
  type RefinementStatus,
} from '../shared/protocol.js';
import { RefinementSkipped, TranslationError, type Translator, type Refiner } from './translate.js';

/** How the session manager tells the outside world (Socket.IO) that something changed. */
export interface SessionEvents {
  segment(sessionId: string, segment: Segment): void;
  cleared(sessionId: string): void;
  state(sessionId: string, state: SessionStatePayload): void;
  ended(sessionId: string, reason: EndReason): void;
  translationStatus(sessionId: string, status: TranslationStatus): void;
  refinementStatus?(sessionId: string, status: RefinementStatus): void;
}

/** Server-side bookkeeping for one segment, on top of the data that is sent to clients. */
interface SegmentState {
  segment: Segment;
  /** Bumped on every text change. A translation is only applied if it is for a newer rev than what is shown. */
  rev: number;
  appliedRev: Map<string, number>;
  lastInterimTranslateAt: number;
  interimTimer: NodeJS.Timeout | null;
}

export interface Session {
  id: string;
  tokenHash: Buffer;
  createdAt: number;
  expiresAt: number;
  endedReason: EndReason | null;
  endedAt: number;
  sourceLang: string;
  targetLang: string;
  live: boolean;
  presenterSocketId: string | null;
  /** Insertion-ordered: the first key is always the oldest segment. */
  segments: Map<string, SegmentState>;
  nextSeq: number;
  /** socket id -> language that audience member is reading. Only the count leaves the server. */
  audienceLangs: Map<string, string>;
  lastTranslationOk: boolean | null;
  lastTranslationProvider: string;
  lastFailureReportAt: number;
  refinementStatus?: RefinementStatus;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: ErrorCode; message: string };

const fail = (error: ErrorCode, message: string): { ok: false; error: ErrorCode; message: string } => ({
  ok: false,
  error,
  message,
});

function hashToken(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

function translateCodeFor(speechCode: string): string {
  return SOURCE_LANGUAGES.find((l) => l.speechCode === speechCode)?.translateCode ?? 'th';
}

export interface SessionManagerOptions {
  translator: Translator;
  refiner?: Refiner | null;
  geminiFallbackEnabled?: boolean;
  events: SessionEvents;
  ttlMs: number;
  maxSessions: number;
  interimTranslateIntervalMs: number;
  /** Ended sessions are remembered this long so late visitors see "session ended" instead of "invalid". */
  tombstoneMs?: number;
}

export class SessionManager {
  private sessions = new Map<string, Session>();
  private cache = new Map<string, string>();
  private inFlight = new Map<string, Promise<string>>();
  private fallbackCache = new Map<string, string>();
  private fallbackInFlight = new Map<string, Promise<string>>();
  private primaryBlockedUntil = 0;
  private primaryError: TranslationError | null = null;
  private readonly tombstoneMs: number;

  constructor(private readonly opts: SessionManagerOptions) {
    this.tombstoneMs = opts.tombstoneMs ?? 60 * 60 * 1000;
  }

  // ---------------------------------------------------------------- lifecycle

  create(now = Date.now()): Result<{ session: Session; token: string }> {
    let active = 0;
    for (const s of this.sessions.values()) if (!s.endedReason) active++;
    if (active >= this.opts.maxSessions) {
      return fail('RATE_LIMITED', 'มี Session เปิดอยู่มากเกินไป ลองใหม่ภายหลัง');
    }
    let id: string;
    do {
      id = '';
      for (let i = 0; i < SESSION_ID_LENGTH; i++) id += SESSION_ID_ALPHABET[randomInt(SESSION_ID_ALPHABET.length)];
    } while (this.sessions.has(id));

    const token = randomBytes(32).toString('base64url');
    const session: Session = {
      id,
      tokenHash: hashToken(token),
      createdAt: now,
      expiresAt: now + this.opts.ttlMs,
      endedReason: null,
      endedAt: 0,
      sourceLang: DEFAULT_SOURCE,
      targetLang: DEFAULT_TARGET,
      live: false,
      presenterSocketId: null,
      segments: new Map(),
      nextSeq: 1,
      audienceLangs: new Map(),
      lastTranslationOk: null,
      lastTranslationProvider: '',
      lastFailureReportAt: 0,
    };
    this.sessions.set(id, session);
    return { ok: true, value: { session, token } };
  }

  /** Look up a session that viewers may join. Distinguishes invalid / unknown / ended / expired. */
  find(sessionId: unknown): Result<Session> {
    if (typeof sessionId !== 'string' || !SESSION_ID_PATTERN.test(sessionId)) {
      return fail('INVALID_SESSION', 'Session ID is not valid.');
    }
    const session = this.sessions.get(sessionId);
    if (!session) return fail('SESSION_NOT_FOUND', 'Session not found. Please scan the QR code again.');
    if (session.endedReason === 'expired') return fail('SESSION_EXPIRED', 'This session has expired.');
    if (session.endedReason === 'ended') return fail('SESSION_ENDED', 'The presenter has ended this session.');
    return { ok: true, value: session };
  }

  /** Same as find(), plus proof that the caller holds the presenter token for this session. */
  authenticate(sessionId: unknown, token: unknown): Result<Session> {
    const found = this.find(sessionId);
    if (!found.ok) return found;
    if (typeof token !== 'string' || token.length === 0 || token.length > 200) {
      return fail('UNAUTHORIZED', 'ไม่มีสิทธิ์ควบคุม Session นี้');
    }
    // Compare hashes in constant time so response timing does not leak how much of the token matched.
    if (!timingSafeEqual(hashToken(token), found.value.tokenHash)) {
      return fail('UNAUTHORIZED', 'ไม่มีสิทธิ์ควบคุม Session นี้');
    }
    return found;
  }

  end(session: Session, reason: EndReason, now = Date.now()): void {
    if (session.endedReason) return;
    session.endedReason = reason;
    session.endedAt = now;
    session.live = false;
    for (const st of session.segments.values()) this.stopTimer(st);
    this.opts.events.ended(session.id, reason);
  }

  /** Expire old sessions and forget long-ended ones. Called on an interval by the server. */
  sweep(now = Date.now()): void {
    for (const session of this.sessions.values()) {
      if (!session.endedReason && now >= session.expiresAt) this.end(session, 'expired', now);
      if (session.endedReason && now - session.endedAt >= this.tombstoneMs) this.sessions.delete(session.id);
    }
  }

  // ---------------------------------------------------------------- presenter actions

  setPresenter(session: Session, socketId: string | null): void {
    session.presenterSocketId = socketId;
    if (socketId === null) session.live = false;
    this.emitState(session);
  }

  setLive(session: Session, live: boolean): void {
    if (session.live === live) return;
    session.live = live;
    this.emitState(session);
  }

  setConfig(session: Session, sourceLang: unknown, targetLang: unknown): Result<null> {
    if (!isSourceLanguage(sourceLang) || !isTargetLanguage(targetLang)) {
      return fail('BAD_REQUEST', 'ภาษาที่เลือกไม่รองรับ');
    }
    const targetChanged = session.targetLang !== targetLang;
    session.sourceLang = sourceLang;
    session.targetLang = targetLang;
    this.emitState(session);
    if (targetChanged) this.backfill(session, targetLang);
    return { ok: true, value: null };
  }

  clear(session: Session): void {
    for (const st of session.segments.values()) this.stopTimer(st);
    session.segments.clear();
    this.opts.events.cleared(session.id);
  }

  /**
   * One update from the browser speech recognizer.
   * - Same segmentId = same sentence; interim updates replace the text, the final one locks it.
   * - Anything that arrives for an already-final segment is a duplicate and is dropped.
   * - Order is the server-assigned `seq` (first time we see a segmentId), not network arrival order.
   */
  handleSpeech(session: Session, input: unknown): Result<null> {
    if (session.endedReason) return fail('SESSION_ENDED', 'Session จบแล้ว');
    if (typeof input !== 'object' || input === null) return fail('BAD_REQUEST', 'ข้อมูลไม่ถูกต้อง');
    const { segmentId, text, isFinal } = input as Record<string, unknown>;
    if (typeof segmentId !== 'string' || !SEGMENT_ID_PATTERN.test(segmentId)) {
      return fail('BAD_REQUEST', 'segmentId ไม่ถูกต้อง');
    }
    if (typeof text !== 'string' || typeof isFinal !== 'boolean') return fail('BAD_REQUEST', 'ข้อมูลไม่ถูกต้อง');
    const clean = text.replace(/\s+/g, ' ').trim();
    if (clean.length > LIMITS.maxTextLength) return fail('BAD_REQUEST', 'ข้อความยาวเกินกำหนด');

    let st = session.segments.get(segmentId);
    if (st?.segment.final) return { ok: true, value: null }; // duplicate after final: ignore
    if (!st) {
      if (clean === '') return { ok: true, value: null }; // nothing to show yet
      st = {
        segment: {
          id: segmentId,
          seq: session.nextSeq++,
          source: '',
          sourceLang: session.sourceLang,
          final: false,
          translations: {},
          createdAt: Date.now(),
        },
        rev: 0,
        appliedRev: new Map(),
        lastInterimTranslateAt: 0,
        interimTimer: null,
      };
      session.segments.set(segmentId, st);
      this.trimHistory(session);
    } else if (!isFinal && st.segment.source === clean) {
      return { ok: true, value: null }; // identical interim: nothing changed
    }

    st.rev++;
    st.segment.source = clean;
    st.segment.final = isFinal;
    if (clean === '') st.segment.translations = {};
    this.opts.events.segment(session.id, st.segment);

    if (clean === '') return { ok: true, value: null };
    if (isFinal) {
      this.stopTimer(st);
      void this.translateSegment(session, st, this.activeLanguages(session));
    } else {
      this.scheduleInterim(session, st);
    }
    return { ok: true, value: null };
  }

  // ---------------------------------------------------------------- audience

  addAudience(session: Session, socketId: string, lang: string): void {
    const isNewLang = !this.activeLanguages(session).includes(lang);
    session.audienceLangs.set(socketId, lang);
    if (isNewLang) this.backfill(session, lang);
  }

  removeAudience(session: Session, socketId: string): void {
    session.audienceLangs.delete(socketId);
  }

  audienceCount(session: Session): number {
    return session.audienceLangs.size;
  }

  snapshot(session: Session): SessionSnapshot {
    const segments = [...session.segments.values()]
      .map((st) => st.segment)
      .filter((s) => s.source !== '')
      .sort((a, b) => a.seq - b.seq);
    return { ...this.state(session), segments, refinementStatus: session.refinementStatus ?? {
      state: this.opts.refiner ? 'on' : 'off', provider: this.opts.refiner?.name ?? '', message: '', at: Date.now(),
    } };
  }

  state(session: Session): SessionStatePayload {
    return {
      sessionId: session.id,
      presenterConnected: session.presenterSocketId !== null,
      live: session.live,
      sourceLang: session.sourceLang,
      targetLang: session.targetLang,
      expiresAt: session.expiresAt,
    };
  }

  /** Raw lookup by ID (no validity checks) — used when a socket that already joined disconnects. */
  get(sessionId: string): Session | undefined {
    return this.sessions.get(sessionId);
  }

  // ---------------------------------------------------------------- translation internals

  private emitState(session: Session): void {
    this.opts.events.state(session.id, this.state(session));
  }

  private activeLanguages(session: Session): string[] {
    const langs = new Set<string>([session.targetLang]);
    for (const lang of session.audienceLangs.values()) langs.add(lang);
    return [...langs];
  }

  private trimHistory(session: Session): void {
    while (session.segments.size > LIMITS.maxHistory) {
      const oldestKey = session.segments.keys().next().value as string;
      const oldest = session.segments.get(oldestKey);
      if (oldest) this.stopTimer(oldest);
      session.segments.delete(oldestKey);
    }
  }

  private stopTimer(st: SegmentState): void {
    if (st.interimTimer) {
      clearTimeout(st.interimTimer);
      st.interimTimer = null;
    }
  }

  /**
   * Interim text changes many times per second. Translating every change would flood the API,
   * so at most one translation per segment per interval runs, always using the newest text.
   */
  private scheduleInterim(session: Session, st: SegmentState): void {
    if (st.interimTimer) return; // a run is already queued; it will read the latest text
    const wait = Math.max(0, st.lastInterimTranslateAt + this.opts.interimTranslateIntervalMs - Date.now());
    st.interimTimer = setTimeout(() => {
      st.interimTimer = null;
      if (st.segment.final || session.endedReason) return;
      st.lastInterimTranslateAt = Date.now();
      void this.translateSegment(session, st, this.activeLanguages(session));
    }, wait);
  }

  /** Translate recent final segments into a language that someone just started reading. */
  private backfill(session: Session, lang: string): void {
    const finals = [...session.segments.values()].filter((st) => st.segment.final && st.segment.source !== '');
    for (const st of finals.slice(-LIMITS.backfillCount)) {
      if (st.segment.translations[lang] === undefined) void this.translateSegment(session, st, [lang]);
    }
  }

  private async translateSegment(session: Session, st: SegmentState, langs: string[]): Promise<void> {
    const rev = st.rev;
    const text = st.segment.source;
    const isFinal = st.segment.final;
    const from = translateCodeFor(st.segment.sourceLang);

    await Promise.all(
      langs.map(async (lang) => {
        if ((st.appliedRev.get(lang) ?? 0) >= rev) return; // already showing this or newer
        let translated: string;
        let usedGemini = false;
        try {
          // Same language in and out: no API call needed.
          try {
            translated = lang === from ? text : await this.translateCached(text, from, lang, isFinal && !this.opts.refiner ? 2 : 1);
          } catch (primaryError) {
            if (!isFinal || !this.opts.geminiFallbackEnabled || !this.opts.refiner) throw primaryError;
            usedGemini = true;
            translated = await this.translateFallback(text, from, lang, this.previousContext(session, st, lang));
          }
        } catch (err) {
          const message = err instanceof TranslationError || err instanceof RefinementSkipped ? err.message : 'แปลภาษาไม่สำเร็จ (ไม่ทราบสาเหตุ)';
          console.error(`[translate] session=${session.id} lang=${lang} final=${isFinal}: ${message}`);
          this.reportTranslation(session, false, message, usedGemini ? this.opts.refiner!.name : this.opts.translator.name);
          if (!session.endedReason && isFinal && rev === st.rev && session.segments.get(st.segment.id) === st) {
            st.segment.translationFailed = { ...st.segment.translationFailed, [lang]: true };
            this.opts.events.segment(session.id, st.segment);
          }
          return;
        }
        // The world may have moved on while we were waiting for the API.
        if (session.endedReason) return;
        if (Date.now() >= session.expiresAt) return;
        if (session.segments.get(st.segment.id) !== st) return; // cleared or trimmed
        if ((st.appliedRev.get(lang) ?? 0) >= rev) return; // a newer translation already landed
        st.appliedRev.set(lang, rev);
        st.segment.translations[lang] = translated;
        if (usedGemini) {
          st.segment.refined = { ...st.segment.refined, [lang]: true };
          session.refinementStatus = { state: 'on', provider: this.opts.refiner!.name, message: 'ใช้ Gemini แปลสำรองสำเร็จ', at: Date.now() };
          this.opts.events.refinementStatus?.(session.id, session.refinementStatus);
        }
        if (st.segment.translationFailed?.[lang]) delete st.segment.translationFailed[lang];
        this.opts.events.segment(session.id, st.segment);
        this.reportTranslation(session, true, usedGemini ? 'ใช้ Gemini แปลสำรองสำเร็จ' : 'OK', usedGemini ? this.opts.refiner!.name : this.opts.translator.name);
        // Publish the fast translation before launching the independent second pass.
        if (isFinal && rev === st.rev && this.opts.refiner && !usedGemini) void this.refineSegment(session, st, lang, rev);
      }),
    );
  }

  private previousContext(session: Session, st: SegmentState, lang: string) {
    return [...session.segments.values()]
      .filter((previous) => previous.segment.seq < st.segment.seq && previous.segment.final && previous.segment.source !== '')
      .sort((a, b) => a.segment.seq - b.segment.seq)
      .slice(-3)
      .map((previous) => ({ source: previous.segment.source, translation: previous.segment.translations[lang] ?? '' }));
  }

  private async refineSegment(session: Session, st: SegmentState, lang: string, rev: number): Promise<void> {
    const refiner = this.opts.refiner;
    if (!refiner) return;
    const context = this.previousContext(session, st, lang);
    const stillCurrent = () => !session.endedReason && Date.now() < session.expiresAt && session.segments.get(st.segment.id) === st && st.rev === rev && st.appliedRev.get(lang) === rev;
    try {
      const refined = (await refiner.refine(st.segment.source, translateCodeFor(st.segment.sourceLang), lang, context)).trim();
      if (!stillCurrent()) return;
      if (!refined) throw new Error('empty refinement');
      st.segment.translations[lang] = refined;
      st.segment.refined = { ...st.segment.refined, [lang]: true };
      this.opts.events.segment(session.id, st.segment);
      session.refinementStatus = { state: 'on', provider: refiner.name, message: 'ขัดเกลาสำเร็จ', at: Date.now() };
    } catch (error) {
      if (!stillCurrent()) return;
      // Never expose provider bodies or affect translationFailed / translation status.
      session.refinementStatus = {
        state: error instanceof RefinementSkipped ? 'on' : 'error', provider: refiner.name,
        message: error instanceof RefinementSkipped ? error.message : 'Gemini ขัดข้อง คงคำแปลชั้นเร็วไว้', at: Date.now(),
      };
    }
    if (session.refinementStatus) this.opts.events.refinementStatus?.(session.id, session.refinementStatus);
  }

  /**
   * Tell the presenter when the status flips. Repeated failures are re-sent at most every 5 s,
   * so an API outage during a long talk does not flood the socket.
   */
  private reportTranslation(session: Session, ok: boolean, message: string, provider = this.opts.translator.name): void {
    const now = Date.now();
    if (session.lastTranslationOk === ok && session.lastTranslationProvider === provider) {
      if (ok) return;
      if (now - session.lastFailureReportAt < 5000) return;
    }
    session.lastTranslationOk = ok;
    session.lastTranslationProvider = provider;
    if (!ok) session.lastFailureReportAt = now;
    this.opts.events.translationStatus(session.id, {
      ok,
      provider,
      message,
      at: Date.now(),
    });
  }

  /** The readiness endpoint follows the same provider/fallback policy as final captions. */
  async checkTranslation() {
    const sample = 'สวัสดีครับ';
    try {
      const translated = await this.translateCached(sample, 'th', 'en', 1);
      return { sample: translated, provider: this.opts.translator.name };
    } catch (error) {
      if (!this.opts.geminiFallbackEnabled || !this.opts.refiner) throw error;
      return { sample: await this.translateFallback(sample, 'th', 'en', []), provider: this.opts.refiner.name };
    }
  }

  private async translateFallback(text: string, from: string, to: string, context: {source: string; translation: string}[]): Promise<string> {
    const refiner = this.opts.refiner;
    if (!refiner) throw new TranslationError('ยังไม่ได้เปิด Gemini สำหรับแปลสำรอง', false);
    const key = JSON.stringify([text, from, to, context]);
    const cached = this.fallbackCache.get(key);
    if (cached !== undefined) return cached;
    const pending = this.fallbackInFlight.get(key);
    if (pending) return pending;
    const run = (async () => {
      const translated = (await refiner.refine(text, from, to, context)).trim();
      if (!translated) throw new TranslationError('Gemini ไม่ส่งคำแปลสำรองกลับมา', false);
      this.fallbackCache.set(key, translated);
      if (this.fallbackCache.size > 2000) this.fallbackCache.delete(this.fallbackCache.keys().next().value as string);
      return translated;
    })();
    this.fallbackInFlight.set(key, run);
    try { return await run; } finally { this.fallbackInFlight.delete(key); }
  }

  private async translatePrimary(text: string, from: string, to: string): Promise<string> {
    if (Date.now() < this.primaryBlockedUntil && this.primaryError) throw this.primaryError;
    try { return await this.opts.translator.translate(text, from, to); }
    catch (error) {
      if (error instanceof TranslationError) {
        this.primaryError = error;
        if (error.status === 429) this.primaryBlockedUntil = Date.now() + (error.retryAfterMs ?? 60000);
        // Without fallback, retain the existing short retry for a transient primary failure.
        else if (error.retryable && this.opts.geminiFallbackEnabled && this.opts.refiner) this.primaryBlockedUntil = Date.now() + 3000;
      }
      throw error;
    }
  }

  private async translateCached(text: string, from: string, to: string, attempts: number): Promise<string> {
    const key = `${from}|${to}|${text}`;
    const cached = this.cache.get(key);
    if (cached !== undefined) return cached;
    // If the exact same request is already on its way, wait for that one instead of calling twice.
    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const run = (async () => {
      let lastErr: unknown;
      for (let i = 0; i < attempts; i++) {
        try {
          const out = await this.translatePrimary(text, from, to);
          this.cache.set(key, out);
          if (this.cache.size > 2000) this.cache.delete(this.cache.keys().next().value as string);
          return out;
        } catch (err) {
          lastErr = err;
          if (err instanceof TranslationError && !err.retryable) break;
          if (i < attempts - 1) await new Promise((r) => setTimeout(r, 300));
        }
      }
      throw lastErr;
    })();
    this.inFlight.set(key, run);
    try {
      return await run;
    } finally {
      this.inFlight.delete(key);
    }
  }
}
