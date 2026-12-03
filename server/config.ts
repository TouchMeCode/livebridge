import { existsSync } from 'node:fs';

// Load .env without an extra dependency: Node >= 21.7 ships process.loadEnvFile().
// Real environment variables (e.g. set in the Render dashboard) always win over the file.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

function readInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Environment variable ${name} must be a positive integer, got "${raw}"`);
  }
  return value;
}

function readBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  if (!raw) return fallback;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  throw new Error(`Environment variable ${name} must be true or false`);
}

export type TranslateProviderName = 'google' | 'azure' | 'google-free';

function pickProvider(): TranslateProviderName {
  const explicit = (process.env.TRANSLATE_PROVIDER ?? '').trim().toLowerCase();
  if (explicit === 'google' || explicit === 'azure' || explicit === 'google-free') return explicit;
  if (explicit !== '') {
    throw new Error(`TRANSLATE_PROVIDER must be google, azure or google-free, got "${explicit}"`);
  }
  // Not set: pick the first official provider that has a key, otherwise the free endpoint.
  if (process.env.GOOGLE_TRANSLATE_API_KEY) return 'google';
  if (process.env.AZURE_TRANSLATOR_KEY) return 'azure';
  return 'google-free';
}

export const config = {
  port: readInt('PORT', 3000),
  isProduction: process.env.NODE_ENV === 'production',
  /** e.g. https://livebridge.onrender.com — used for the QR code. Empty = use the browser's origin. */
  publicUrl: (process.env.PUBLIC_URL ?? '').trim().replace(/\/+$/, ''),
  /** Password needed to open the presenter dashboard and create sessions. Empty = open (warned). */
  presenterAccessKey: process.env.PRESENTER_ACCESS_KEY ?? '',
  sessionTtlMinutes: readInt('SESSION_TTL_MINUTES', 240),
  maxSessions: readInt('MAX_SESSIONS', 200),
  translateProvider: pickProvider(),
  googleApiKey: process.env.GOOGLE_TRANSLATE_API_KEY ?? '',
  azureKey: process.env.AZURE_TRANSLATOR_KEY ?? '',
  azureRegion: process.env.AZURE_TRANSLATOR_REGION ?? '',
  azureEndpoint: (process.env.AZURE_TRANSLATOR_ENDPOINT ?? 'https://api.cognitive.microsofttranslator.com').replace(/\/+$/, ''),
  translateTimeoutMs: readInt('TRANSLATE_TIMEOUT_MS', 5000),
  /** Minimum gap between translations of the same still-changing (interim) segment. */
  interimTranslateIntervalMs: readInt('INTERIM_TRANSLATE_INTERVAL_MS', 700),
  geminiApiKey: (process.env.GEMINI_API_KEY ?? '').trim(),
  // Verified against Google's model/pricing docs on 2026-12-02; no key means disabled.
  geminiModel: (process.env.GEMINI_MODEL ?? '').trim() || 'gemini-3.5-flash-lite',
  geminiTimeoutMs: readInt('GEMINI_TIMEOUT_MS', 6000),
  /** Final captions may use Gemini directly when the fast provider fails. */
  geminiFallbackEnabled: readBool('GEMINI_FALLBACK_ENABLED', true),
  // Conservative local cap; verify the actual project quota in AI Studio before increasing.
  geminiMaxRpm: readInt('GEMINI_MAX_RPM', 1),
};

export type AppConfig = typeof config;

/** Human-readable warnings shown in the server log and on the presenter dashboard. */
export function configWarnings(c: AppConfig): string[] {
  const warnings: string[] = [];
  if (!c.presenterAccessKey) {
    warnings.push('PRESENTER_ACCESS_KEY ยังไม่ได้ตั้ง — ใครก็เปิดหน้า Presenter และสร้าง Session ได้');
  }
  if (c.translateProvider === 'google-free') {
    warnings.push('กำลังใช้ Google Translate endpoint ฟรีแบบไม่เป็นทางการ (ไม่มี SLA อาจถูกจำกัดได้) แนะนำตั้ง GOOGLE_TRANSLATE_API_KEY หรือ AZURE_TRANSLATOR_KEY');
  }
  if (c.translateProvider === 'google' && !c.googleApiKey) {
    warnings.push('TRANSLATE_PROVIDER=google แต่ยังไม่ได้ตั้ง GOOGLE_TRANSLATE_API_KEY');
  }
  if (c.translateProvider === 'azure' && !c.azureKey) {
    warnings.push('TRANSLATE_PROVIDER=azure แต่ยังไม่ได้ตั้ง AZURE_TRANSLATOR_KEY');
  }
  if (c.isProduction && !c.publicUrl) {
    warnings.push('PUBLIC_URL ยังไม่ได้ตั้ง — QR จะใช้ URL ที่เปิดหน้า Presenter อยู่ (ห้ามเปิดผ่าน localhost)');
  }
  return warnings;
}
