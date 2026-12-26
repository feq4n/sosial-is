import { createHmac } from 'node:crypto';

const TIMEOUT_MS = 8_000;
const MAX_BODY_BYTES = 10_000;

const SUBJECT_MIN = 3;
const SUBJECT_MAX = 150;
const STAFF_MESSAGE_MIN = 5;
const CONTACT_MESSAGE_MIN = 10;
const MESSAGE_MAX = 3000;
const NAME_MIN = 2;
const NAME_MAX = 100;
const GROUP_MAX = 50;
const EMAIL_MIN = 5;
const EMAIL_MAX = 160;

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const CAPTCHA_TOKEN_MAX = 2048;
// MÜVƏQQƏTİ: CAPTCHA-nı geri qaytarmaq üçün `false` edin (src/components/Turnstile.tsx-də də).
const CAPTCHA_TEMPORARILY_DISABLED: boolean = true;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const ERRORS = {
  method_not_allowed: [405, 'Bu əməliyyat dəstəklənmir.'],
  forbidden_origin: [403, 'Sorğu bu ünvandan qəbul edilmir.'],
  unsupported_media: [415, 'Sorğu JSON formatında olmalıdır.'],
  payload_too_large: [413, 'Sorğu çox böyükdür.'],
  invalid_request: [400, 'Daxil edilən məlumatlar düzgün deyil. Sahələri yoxlayın.'],
  captcha_failed: [400, 'Təhlükəsizlik yoxlaması (CAPTCHA) uğursuz oldu. Yenidən cəhd edin.'],
  rate_limited: [429, 'Qısa müddətdə çox mesaj göndərdiniz. Bir az gözləyib yenidən cəhd edin.'],
  not_configured: [503, 'Mesaj xidməti hazırda aktiv deyil.'],
  upstream_error: [502, 'Mesajı göndərmək mümkün olmadı. Bir az sonra yenidən cəhd edin.'],
} as const;
type ErrCode = keyof typeof ERRORS;

function json(status: number, body: unknown, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

function fail(code: ErrCode, extra: Record<string, string> = {}) {
  const [status, message] = ERRORS[code];
  return json(status, { error: { code, message } }, extra);
}

function clientIp(req: Request): string {
  const h = req.headers;
  const raw = h.get('x-vercel-forwarded-for') ?? h.get('x-real-ip') ?? h.get('x-forwarded-for') ?? 'unknown';
  return raw.split(',')[0].trim().slice(0, 64) || 'unknown';
}

function clientKey(ip: string): string {
  const salt = (process.env.IP_HASH_SALT ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  return `ip:${createHmac('sha256', salt).update(ip).digest('hex').slice(0, 32)}`;
}

function originAllowed(req: Request): boolean {
  const origin = req.headers.get('origin');
  // Brauzer POST sorğularına həmişə Origin əlavə edir; başlıqsız sorğu (skript/curl) qəbul edilmir.
  if (!origin) return false;
  let host: string;
  try { host = new URL(origin).host; } catch { return false; }
  const own = new Set([new URL(req.url).host, req.headers.get('x-forwarded-host') ?? '']);
  if (own.has(host)) return true;
  const extra = (process.env.CHAT_ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return extra.includes(origin);
}

function supabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return url && key ? { url, key } : null;
}

const clean = (v: unknown): string | null => (typeof v === 'string' ? v.replace(CONTROL, '').replace(/\s+/g, ' ').trim() : null);
const cleanMultiline = (v: unknown): string | null => (typeof v === 'string' ? v.replace(CONTROL, '').trim() : null);
const between = (v: string | null, min: number, max: number): v is string => v !== null && v.length >= min && v.length <= max;

/**
 * Cloudflare Turnstile tokenini yoxlayır. TURNSTILE_SECRET_KEY təyin olunmayıbsa CAPTCHA söndürülüb (true).
 * Cloudflare əlçatmazdırsa sorğu rədd edilir (fail-closed): bot qoruması səssizcə keçilmir.
 */
async function captchaOk(token: unknown, ip: string): Promise<boolean> {
  if (CAPTCHA_TEMPORARILY_DISABLED) return true;
  const secret = (process.env.TURNSTILE_SECRET_KEY ?? '').trim();
  if (!secret) {
    // Production-da secret unudulubsa bot qoruması səssizcə söndürülməsin (fail-closed); lokal/preview-da icazə verilir.
    if (process.env.VERCEL_ENV === 'production') { console.error('[guest-message] TURNSTILE_SECRET_KEY production-da təyin olunmayıb'); return false; }
    return true;
  }
  if (typeof token !== 'string' || token.length < 10 || token.length > CAPTCHA_TOKEN_MAX) return false;
  try {
    const form = new URLSearchParams({ secret, response: token });
    if (ip && ip !== 'unknown') form.set('remoteip', ip);
    const res = await fetch(TURNSTILE_VERIFY_URL, { method: 'POST', body: form, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: unknown };
    return data?.success === true;
  } catch {
    return false;
  }
}

interface RpcCall { fn: string; args: Record<string, unknown> }

function buildStaffMessage(body: Record<string, unknown>, key: string): RpcCall | null {
  const recipient = typeof body.recipientId === 'string' ? body.recipientId : '';
  const name = clean(body.senderName);
  const group = clean(body.senderGroup);
  const subject = clean(body.subject);
  const message = cleanMultiline(body.message);
  if (!UUID_RE.test(recipient)) return null;
  if (!between(name, 1, NAME_MAX) || !between(group, 1, GROUP_MAX)) return null;
  if (!between(subject, SUBJECT_MIN, SUBJECT_MAX) || !between(message, STAFF_MESSAGE_MIN, MESSAGE_MAX)) return null;
  return {
    fn: 'send_guest_staff_message',
    args: { p_recipient_id: recipient, p_subject: subject, p_message: message, p_sender_name: name, p_sender_group: group, p_client_key: key },
  };
}

function buildContact(body: Record<string, unknown>, key: string): RpcCall | null {
  const name = clean(body.name);
  const email = clean(body.email);
  const subject = clean(body.subject);
  const message = cleanMultiline(body.message);
  if (!between(name, NAME_MIN, NAME_MAX)) return null;
  if (!between(email, EMAIL_MIN, EMAIL_MAX) || !EMAIL_RE.test(email)) return null;
  if (!between(subject, SUBJECT_MIN, SUBJECT_MAX) || !between(message, CONTACT_MESSAGE_MIN, MESSAGE_MAX)) return null;
  return {
    fn: 'submit_contact_message',
    args: { p_name: name, p_email: email, p_subject: subject, p_message: message, p_client_key: key },
  };
}

async function callRpc(cfg: { url: string; key: string }, call: RpcCall): Promise<ErrCode | null> {
  try {
    const res = await fetch(`${cfg.url}/rest/v1/rpc/${call.fn}`, {
      method: 'POST',
      headers: {
        apikey: cfg.key,
        ...(cfg.key.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${cfg.key}` }),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(call.args),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return null;
    let code = '';
    let message = '';
    try {
      const err = (await res.json()) as { code?: unknown; message?: unknown };
      code = typeof err?.code === 'string' ? err.code : '';
      message = typeof err?.message === 'string' ? err.message : '';
    } catch {
      code = '';
    }
    if (message === 'message-rate-limit' || code === '54000') return 'rate_limited';
    if (code === '23514' || message.startsWith('invalid-')) return 'invalid_request';
    console.error('[guest-message] rpc failed', { fn: call.fn, status: res.status, code });
    return 'upstream_error';
  } catch (e) {
    console.error('[guest-message] rpc request failed', (e as { name?: string })?.name ?? 'error');
    return 'upstream_error';
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!originAllowed(request)) return fail('forbidden_origin');
  if (!(request.headers.get('content-type') ?? '').toLowerCase().includes('application/json')) return fail('unsupported_media');
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return fail('payload_too_large');

  let text: string;
  try { text = await request.text(); } catch { return fail('invalid_request'); }
  if (text.length > MAX_BODY_BYTES) return fail('payload_too_large');
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return fail('invalid_request'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fail('invalid_request');
  const body = parsed as Record<string, unknown>;

  if (typeof body.website === 'string' && body.website.trim() !== '') return json(200, { ok: true });

  const ip = clientIp(request);
  const key = clientKey(ip);
  let call: RpcCall | null;
  if (body.kind === 'staff_message') call = buildStaffMessage(body, key);
  else if (body.kind === 'contact') call = buildContact(body, key);
  else return fail('invalid_request');
  if (!call) return fail('invalid_request');

  const cfg = supabaseConfig();
  if (!cfg) return fail('not_configured');

  if (!(await captchaOk(body.captchaToken, ip))) return fail('captcha_failed');

  const error = await callRpc(cfg, call);
  if (error === 'rate_limited') return fail('rate_limited', { 'Retry-After': '900' });
  if (error) return fail(error);
  return json(200, { ok: true });
}

export function GET(): Response {
  return fail('method_not_allowed', { Allow: 'POST' });
}
