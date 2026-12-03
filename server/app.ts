import { createHash, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { Server, type Socket } from 'socket.io';
import {
  LIMITS,
  isTargetLanguage,
  type AckResult,
  type ClientToServerEvents,
  type CreateSessionResponse,
  type PublicConfig,
  type ServerToClientEvents,
} from '../shared/protocol.js';
import { configWarnings, type AppConfig } from './config.js';
import { SessionManager, type Session } from './sessions.js';
import { createRefiner, type Refiner, type Translator } from './translate.js';

interface SocketData {
  role: 'presenter' | 'audience' | null;
  sessionId: string | null;
}

type IoServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type IoSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const room = (sessionId: string) => `s:${sessionId}`;

/** Constant-time string comparison (hash first so different lengths do not leak via timing). */
function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

/** Token bucket: `perSecond` refill, up to `burst` saved up. Returns false when the caller must be refused. */
function rateLimiter(perSecond: number, burst: number) {
  let tokens = burst;
  let last = Date.now();
  return () => {
    const now = Date.now();
    tokens = Math.min(burst, tokens + ((now - last) / 1000) * perSecond);
    last = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}

/** Fixed-window counter per IP for HTTP endpoints. */
function ipLimiter(maxPerWindow: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const ip = req.ip ?? 'unknown';
    let entry = hits.get(ip);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(ip, entry);
    }
    entry.count++;
    if (hits.size > 10_000) hits.clear(); // memory guard against IP spraying
    if (entry.count > maxPerWindow) {
      res.status(429).json({ error: 'RATE_LIMITED', message: 'เรียกถี่เกินไป กรุณารอสักครู่' });
      return;
    }
    next();
  };
}

export interface AppOptions {
  config: AppConfig;
  translator: Translator;
  refiner?: Refiner | null;
  /** Folder with the built React app. Missing folder = API-only (used by tests / dev). */
  clientDir?: string;
  /** Max POST /api/sessions per IP per 10 minutes. Default 30 (plenty for a presenter, stops scripts). */
  sessionCreateLimit?: number;
}

export interface App {
  httpServer: HttpServer;
  io: IoServer;
  manager: SessionManager;
  close(): Promise<void>;
}

export function createApp({ config, translator, refiner = createRefiner(config), clientDir, sessionCreateLimit = 30 }: AppOptions): App {
  const app = express();
  const httpServer = createServer(app);
  const io: IoServer = new Server(httpServer, {
    maxHttpBufferSize: LIMITS.maxSocketPayloadBytes,
    // Default is same-origin only, which is what we want: no cross-site sockets.
    pingInterval: 10_000,
    pingTimeout: 8_000,
  });

  const manager = new SessionManager({
    translator,
    refiner,
    geminiFallbackEnabled: config.geminiFallbackEnabled,
    ttlMs: config.sessionTtlMinutes * 60_000,
    maxSessions: config.maxSessions,
    interimTranslateIntervalMs: config.interimTranslateIntervalMs,
    events: {
      segment: (id, segment) => io.to(room(id)).emit('segment', segment),
      cleared: (id) => io.to(room(id)).emit('cleared'),
      state: (id, state) => io.to(room(id)).emit('session:state', state),
      ended: (id, reason) => io.to(room(id)).emit('session:ended', { reason }),
      translationStatus: (id, status) => {
        const presenter = manager.get(id)?.presenterSocketId;
        if (presenter) io.to(presenter).emit('translation:status', status);
      },
      refinementStatus: (id, status) => {
        const presenter = manager.get(id)?.presenterSocketId;
        if (presenter) io.to(presenter).emit('refiner:status', status);
      },
    },
  });

  const sweepTimer = setInterval(() => manager.sweep(), 15_000);
  sweepTimer.unref();

  // ------------------------------------------------------------------ HTTP

  // Behind Render / Cloudflare there is exactly one proxy hop; this makes req.ip and req.protocol correct.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'self'",
    );
    if (config.isProduction) {
      // Force HTTPS: the microphone only works on secure pages, and keys/tokens must not travel in clear text.
      if (req.headers['x-forwarded-proto'] === 'http') {
        res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
        return;
      }
      res.setHeader('Strict-Transport-Security', 'max-age=15552000');
    }
    next();
  });

  const json = express.json({ limit: '2kb' });

  const hasAccess = (req: Request) =>
    !config.presenterAccessKey || safeEqual(String(req.headers['x-access-key'] ?? ''), config.presenterAccessKey);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, uptimeSeconds: Math.round(process.uptime()) });
  });

  app.get('/api/config', (_req, res) => {
    const body: PublicConfig = {
      requiresAccessKey: Boolean(config.presenterAccessKey),
      publicUrl: config.publicUrl,
      translationProvider: translator.name,
      translationOfficial: translator.official,
      refinerName: refiner?.name ?? '',
      warnings: configWarnings(config),
    };
    res.json(body);
  });

  app.post('/api/access/check', ipLimiter(20, 10 * 60_000), (req, res) => {
    if (!hasAccess(req)) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'รหัสเข้าใช้งานไม่ถูกต้อง' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/sessions', ipLimiter(sessionCreateLimit, 10 * 60_000), json, (req, res) => {
    if (!hasAccess(req)) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'รหัสเข้าใช้งานไม่ถูกต้อง' });
      return;
    }
    const created = manager.create();
    if (!created.ok) {
      res.status(429).json({ error: created.error, message: created.message });
      return;
    }
    const body: CreateSessionResponse = {
      sessionId: created.value.session.id,
      presenterToken: created.value.token,
      expiresAt: created.value.session.expiresAt,
    };
    console.log(`[session] created ${body.sessionId}`);
    res.status(201).json(body);
  });

  /** Lets the dashboard show "Translation API: OK / error" before anyone speaks. */
  app.post('/api/translate/check', ipLimiter(30, 10 * 60_000), async (req, res) => {
    if (!hasAccess(req)) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'รหัสเข้าใช้งานไม่ถูกต้อง' });
      return;
    }
    const started = Date.now();
    try {
      const checked = await manager.checkTranslation();
      res.json({ ok: true, ...checked, latencyMs: Date.now() - started });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'แปลภาษาไม่สำเร็จ';
      res.status(502).json({ ok: false, provider: translator.name, message });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Not found' });
  });

  if (clientDir && existsSync(path.join(clientDir, 'index.html'))) {
    app.use(express.static(clientDir, { index: false, maxAge: '1h' }));
    // Single-page app: every other GET (/, /s/<id>) gets index.html and React decides what to show.
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(clientDir, 'index.html'));
    });
  }

  // ------------------------------------------------------------------ Socket.IO

  const reply = <T>(ack: unknown, value: AckResult<T>) => {
    if (typeof ack === 'function') ack(value);
  };

  const sendAudienceCount = (session: Session) => {
    if (session.presenterSocketId) {
      io.to(session.presenterSocketId).emit('audience:count', manager.audienceCount(session));
    }
  };

  /** Remove the socket from whatever role/session it had before (re-join, role switch, disconnect). */
  const leaveCurrent = (socket: IoSocket) => {
    const { role, sessionId } = socket.data;
    if (!sessionId) return;
    const session = manager.get(sessionId);
    void socket.leave(room(sessionId));
    socket.data.role = null;
    socket.data.sessionId = null;
    if (!session) return;
    if (role === 'audience') {
      manager.removeAudience(session, socket.id);
      sendAudienceCount(session);
    } else if (role === 'presenter' && session.presenterSocketId === socket.id) {
      manager.setPresenter(session, null);
    }
  };

  /** Returns the session only if this socket is its current, authenticated presenter. */
  const presenterSession = (socket: IoSocket): Session | null => {
    if (socket.data.role !== 'presenter' || !socket.data.sessionId) return null;
    const session = manager.get(socket.data.sessionId);
    if (!session || session.presenterSocketId !== socket.id || session.endedReason) return null;
    return session;
  };

  io.on('connection', (socket: IoSocket) => {
    socket.data.role = null;
    socket.data.sessionId = null;
    const allow = rateLimiter(25, 60); // speech recognizers can emit several interim updates per second

    // Any handler error must not crash the server or leave the client waiting forever.
    const guard =
      <A extends unknown[]>(handler: (...args: A) => void) =>
      (...args: A) => {
        if (!allow()) {
          const ack = args.find((a) => typeof a === 'function');
          reply(ack, { ok: false, error: 'RATE_LIMITED', message: 'ส่งข้อมูลถี่เกินไป' });
          return;
        }
        try {
          handler(...args);
        } catch (err) {
          console.error('[socket] handler error', err);
          const ack = args.find((a) => typeof a === 'function');
          reply(ack, { ok: false, error: 'SERVER_ERROR', message: 'Server error' });
        }
      };

    socket.on(
      'presenter:join',
      guard((req, ack) => {
        const auth = manager.authenticate(req?.sessionId, req?.token);
        if (!auth.ok) return reply(ack, auth);
        const session = auth.value;
        leaveCurrent(socket);
        // Only one controlling tab per session: a newer tab (e.g. after refresh) takes over.
        const previous = session.presenterSocketId;
        if (previous && previous !== socket.id) {
          const old = io.sockets.sockets.get(previous);
          if (old) {
            old.emit('presenter:replaced');
            old.data.role = null;
            old.data.sessionId = null;
            void old.leave(room(session.id));
          }
        }
        socket.data.role = 'presenter';
        socket.data.sessionId = session.id;
        void socket.join(room(session.id));
        manager.setPresenter(session, socket.id);
        sendAudienceCount(session);
        reply(ack, { ok: true, data: manager.snapshot(session) });
      }),
    );

    socket.on(
      'presenter:speech',
      guard((req) => {
        const session = presenterSession(socket);
        if (!session) return;
        const result = manager.handleSpeech(session, req);
        if (!result.ok) console.warn(`[speech] rejected from ${session.id}: ${result.message}`);
      }),
    );

    socket.on(
      'presenter:config',
      guard((req, ack) => {
        const session = presenterSession(socket);
        if (!session) return reply(ack, { ok: false, error: 'UNAUTHORIZED', message: 'ไม่มีสิทธิ์' });
        const result = manager.setConfig(session, req?.sourceLang, req?.targetLang);
        reply(ack, result.ok ? { ok: true, data: null } : result);
      }),
    );

    socket.on(
      'presenter:live',
      guard((req) => {
        const session = presenterSession(socket);
        if (session && typeof req?.live === 'boolean') manager.setLive(session, req.live);
      }),
    );

    socket.on(
      'presenter:clear',
      guard((ack) => {
        const session = presenterSession(socket);
        if (!session) return reply(ack, { ok: false, error: 'UNAUTHORIZED', message: 'ไม่มีสิทธิ์' });
        manager.clear(session);
        reply(ack, { ok: true, data: null });
      }),
    );

    socket.on(
      'presenter:end',
      guard((ack) => {
        const session = presenterSession(socket);
        if (!session) return reply(ack, { ok: false, error: 'UNAUTHORIZED', message: 'ไม่มีสิทธิ์' });
        manager.end(session, 'ended');
        console.log(`[session] ended ${session.id}`);
        reply(ack, { ok: true, data: null });
      }),
    );

    socket.on(
      'audience:join',
      guard((req, ack) => {
        const found = manager.find(req?.sessionId);
        if (!found.ok) return reply(ack, found);
        const lang = isTargetLanguage(req?.lang) ? req.lang : found.value.targetLang;
        const session = found.value;
        leaveCurrent(socket);
        socket.data.role = 'audience';
        socket.data.sessionId = session.id;
        void socket.join(room(session.id));
        manager.addAudience(session, socket.id, lang);
        sendAudienceCount(session);
        reply(ack, { ok: true, data: manager.snapshot(session) });
      }),
    );

    socket.on(
      'audience:lang',
      guard((req, ack) => {
        if (socket.data.role !== 'audience' || !socket.data.sessionId) {
          return reply(ack, { ok: false, error: 'BAD_REQUEST', message: 'Join a session first.' });
        }
        const session = manager.get(socket.data.sessionId);
        if (!session || session.endedReason) {
          return reply(ack, { ok: false, error: 'SESSION_ENDED', message: 'Session has ended.' });
        }
        if (!isTargetLanguage(req?.lang)) {
          return reply(ack, { ok: false, error: 'BAD_REQUEST', message: 'Unsupported language.' });
        }
        manager.addAudience(session, socket.id, req.lang);
        reply(ack, { ok: true, data: null });
      }),
    );

    socket.on('disconnect', () => leaveCurrent(socket));
  });

  return {
    httpServer,
    io,
    manager,
    close: () =>
      new Promise<void>((resolve) => {
        clearInterval(sweepTimer);
        io.close(() => resolve());
      }),
  };
}
