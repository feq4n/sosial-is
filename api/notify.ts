/// <reference types="node" />
/**
 * Bildiriş çatdırılması — Vercel Function: POST /api/notify
 *
 * Supabase Database Webhook (public.notifications, INSERT) bu endpoint-i çağırır; burada:
 *   * Web Push (brauzer/telefon, sayt bağlı olsa da) — istifadəçinin bütün abunəliklərinə;
 *   * e-poçt (Resend) — yalnız `message` və `reply` növləri üçün.
 *
 * Təhlükəsizlik:
 *   * Yalnız NOTIFY_WEBHOOK_SECRET ilə uyğun gələn sorğu qəbul edilir (sabit vaxtlı müqayisə). Gövdədəki məzmuna
 *     güvənilmir: yalnız notification id götürülür, sətir verilənlər bazasından service_role ilə oxunur.
 *   * SUPABASE_SERVICE_ROLE_KEY yalnız bu serverdə oxunur (VITE_ prefiksi OLMAMALIDIR), brauzerə çatmır.
 *   * Mətnlər e-poçtda HTML-escape edilir; href yalnız "/" ilə başlayan daxili yol ola bilər.
 *   * Xəta cavablarında açar, abunəlik məlumatı və ya provayder cavabı yoxdur.
 *   * İstifadəçi seçimi (notification_prefs: push_on / email_on) nəzərə alınır.
 *   * Ölmüş push abunəlikləri (404/410) avtomatik silinir.
 *
 * Bu fayl bilərəkdən özünə yetərlidir (nisbi import yoxdur), api/chat.ts kimi.
 */
import { timingSafeEqual } from 'node:crypto';
import webpush from 'web-push';

const SITE_URL = 'https://sosial-is.info';
const TIMEOUT_MS = 8_000;
const MAX_BODY_BYTES = 20_000;
const EMAIL_KINDS = new Set(['message', 'reply']);
const PUSH_KINDS = new Set(['message', 'reply', 'form', 'schedule', 'system']);

interface Notification { id: string; user_id: string; kind: string; title: string; body: string; href: string; delivered_at?: string | null; processing_until?: string | null }
interface Sub { id: string; endpoint: string; p256dh: string; auth: string }

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function supabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return url && key ? { url, key } : null;
}

async function sb<T>(cfg: { url: string; key: string }, path: string, init: RequestInit = {}): Promise<T | null> {
  try {
    const res = await fetch(`${cfg.url}${path}`, {
      ...init,
      // Yeni "sb_secret_..." açarları JWT deyil: Authorization başlığında göndərilsə Supabase 401 qaytarır (yalnız apikey).
      headers: { apikey: cfg.key, ...(cfg.key.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${cfg.key}` }), 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as T | null;
  } catch { return null; }
}

function absolute(href: string): string {
  return `${SITE_URL}${href.startsWith('/') && !href.startsWith('//') ? href : '/dashboard/notifications'}`;
}

async function sendPush(cfg: { url: string; key: string }, n: Notification, subs: Sub[]): Promise<{ sent: number; failed: number }> {
  const pub = process.env.VAPID_PUBLIC_KEY?.trim() || process.env.VITE_VAPID_PUBLIC_KEY?.trim();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!subs.length) return { sent: 0, failed: 0 };
  if (!pub || !priv) { console.error('notify: VAPID keys are not configured'); return { sent: 0, failed: subs.length }; }
  const subject = process.env.VAPID_SUBJECT?.trim() || SITE_URL;
  const payload = JSON.stringify({ title: n.title, body: n.body, url: absolute(n.href), tag: n.kind, id: n.id });
  let sent = 0; let failed = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        payload,
        { vapidDetails: { subject, publicKey: pub, privateKey: priv }, TTL: 60 * 60 * 24, timeout: TIMEOUT_MS },
      );
      sent += 1;
    } catch (e) {
      failed += 1;
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) {
        // Ölü abunəlik həmişəlik itib: silinir və təkrar cəhd tələb etmir.
        failed -= 1;
        await sb(cfg, `/rest/v1/push_subscriptions?id=eq.${s.id}`, { method: 'DELETE' });
      }
      // 401/403 adətən VITE_VAPID_PUBLIC_KEY ilə VAPID_PRIVATE_KEY cütünün uyğunsuzluğudur (köhnə abunə yeni açarla işləmir).
      else console.error('notify: push failed', { status: code ?? 'unknown', kind: n.kind });
    }
  }));
  return { sent, failed };
}

/** 'skipped' = e-poçt konfiqurasiya olunmayıb və ya ünvan yoxdur (təkrar cəhd mənasızdır); 'failed' = müvəqqəti xəta. */
async function sendEmail(to: string, n: Notification): Promise<'sent' | 'failed' | 'skipped'> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.NOTIFY_EMAIL_FROM?.trim();
  if (!apiKey || !from || !to) return 'skipped';
  const link = absolute(n.href);
  const html = `<div style="font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:16px;color:#111">
<h2 style="margin:0 0 8px;font-size:18px">${esc(n.title)}</h2>
<p style="margin:0 0 16px;color:#444;white-space:pre-wrap">${esc(n.body)}</p>
<p style="margin:0 0 24px"><a href="${esc(link)}" style="background:#1d4ed8;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;display:inline-block">Sosial İş-də aç</a></p>
<p style="margin:0;font-size:12px;color:#777">Bu bildirişi Sosial İş saytından aldınız. Bildiriş seçimlərini kabinetdə dəyişə bilərsiniz.</p></div>`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject: n.title.slice(0, 150), html, text: `${n.title}\n\n${n.body}\n\n${link}` }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res.ok ? 'sent' : 'failed';
  } catch { return 'failed'; }
}

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.NOTIFY_WEBHOOK_SECRET?.trim();
  const cfg = supabaseConfig();
  if (!secret || !cfg) return json(503, { error: 'not_configured' });

  const given = request.headers.get('x-webhook-secret') ?? '';
  if (!given || !safeEqual(given, secret)) return json(401, { error: 'unauthorized' });

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json(413, { error: 'payload_too_large' });
  let id: unknown;
  try { id = (JSON.parse(raw) as { record?: { id?: unknown } })?.record?.id; } catch { return json(400, { error: 'invalid_request' }); }
  if (typeof id !== 'string' || !UUID_RE.test(id)) return json(400, { error: 'invalid_request' });

  const rows = await sb<Notification[]>(cfg, `/rest/v1/notifications?id=eq.${id}&select=id,user_id,kind,title,body,href,delivered_at&limit=1`);
  const n = rows?.[0];
  if (!n) { console.error('notify: notification not found or database read failed'); return json(404, { error: 'not_found' }); }
  if (n.delivered_at) return json(200, { ok: true, duplicate: true });

  const now = new Date();
  const leaseUntil = new Date(now.getTime() + 60_000).toISOString();
  const claimed = await sb<{ id: string }[]>(cfg, `/rest/v1/notifications?id=eq.${id}&delivered_at=is.null&or=(processing_until.is.null,processing_until.lt.${encodeURIComponent(now.toISOString())})&select=id`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ processing_until: leaseUntil }),
  });
  if (!claimed) { console.error('notify: could not claim notification'); return json(502, { error: 'claim_failed' }); }
  if (!claimed.length) return json(200, { ok: true, duplicate: true });

  const prefs = (await sb<{ push_on: boolean; email_on: boolean }[]>(cfg, `/rest/v1/notification_prefs?user_id=eq.${n.user_id}&select=push_on,email_on&limit=1`))?.[0];
  const pushOn = prefs?.push_on ?? true;
  const emailOn = prefs?.email_on ?? true;

  let pushed = 0; let pushFailed = 0; let emailed = false; let emailFailed = false;
  if (pushOn && PUSH_KINDS.has(n.kind)) {
    const subs = (await sb<Sub[]>(cfg, `/rest/v1/push_subscriptions?user_id=eq.${n.user_id}&select=id,endpoint,p256dh,auth`)) ?? [];
    if (!subs.length) console.error('notify: user has no push subscriptions');
    const result = await sendPush(cfg, n, subs);
    pushed = result.sent;
    pushFailed = result.failed;
  }
  if (emailOn && EMAIL_KINDS.has(n.kind)) {
    const user = await sb<{ email?: string }>(cfg, `/auth/v1/admin/users/${n.user_id}`);
    const outcome = await sendEmail(user?.email ?? '', n);
    emailed = outcome === 'sent';
    emailFailed = outcome === 'failed';
  }
  const retry = pushFailed > 0 || emailFailed;
  await sb(cfg, `/rest/v1/notifications?id=eq.${id}`, {
    method: 'PATCH',
    body: JSON.stringify(retry
      ? { processing_until: null, delivered_at: null }
      : { processing_until: null, delivered_at: new Date().toISOString() }),
  });
  return json(200, { ok: true, pushed, emailed, retry });
}

export function GET(): Response {
  return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405, headers: { Allow: 'POST', 'Content-Type': 'application/json' } });
}
