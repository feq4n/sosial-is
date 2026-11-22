/// <reference types="node" />
/**
 * Bildiriş çatdırılması — Vercel Function: POST /api/notify
 *
 * Supabase Database Webhook (public.notifications, INSERT) bu endpoint-i çağırır; burada:
 *   * Web Push (brauzer/telefon, sayt bağlı olsa da) — istifadəçinin bütün abunəliklərinə;
 *   * e-poçt (Resend, bir neçə hesab sıra ilə: limit/xəta olarsa növbətisinə keçir) — yalnız `message` və `reply` növləri üçün.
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

interface Notification { id: string; user_id: string; kind: string; title: string; body: string; href: string; delivered_at?: string | null; processing_until?: string | null; push_done?: boolean | null; email_done?: boolean | null }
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

interface MailAccount { apiKey: string; from: string; label: string }

/** Limitə düşmüş/xətalı hesabların "soyuma" vaxtı (yaddaşda, instansa görə). Açar → bitmə vaxtı (ms). */
const MAIL_COOLDOWN = new Map<string, number>();
const MAX_MAIL_ATTEMPTS = 8;
const DOMAIN_RE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

/**
 * Resend hesabları sıra ilə. İki mənbə:
 *   1) köhnə cüt: RESEND_API_KEY + NOTIFY_EMAIL_FROM (varsa siyahının əvvəlində);
 *   2) RESEND_ACCOUNTS: `açar|hədəf` qeydləri, `;` və ya yeni sətirlə ayrılır. Hədəf ya domendir
 *      (mail.sosial-is.info → "Sosial İş <noreply@mail.sosial-is.info>"), ya da tam "Ad <ünvan>".
 */
function mailAccounts(): MailAccount[] {
  const name = process.env.NOTIFY_EMAIL_FROM_NAME?.trim() || 'Sosial İş';
  const local = process.env.NOTIFY_EMAIL_LOCAL?.trim() || 'noreply';
  const out: MailAccount[] = [];
  const add = (apiKey: string, target: string) => {
    if (!apiKey || /\s/.test(apiKey) || out.some((a) => a.apiKey === apiKey)) return;
    const from = target.includes('<') ? target : DOMAIN_RE.test(target) ? `${name} <${local}@${target.toLowerCase()}>` : '';
    if (!from) { console.error('notify: invalid RESEND_ACCOUNTS entry', { index: out.length }); return; }
    out.push({ apiKey, from, label: /@([^>\s]+)/.exec(from)?.[1] ?? 'unknown' });
  };
  const legacyKey = process.env.RESEND_API_KEY?.trim();
  const legacyFrom = process.env.NOTIFY_EMAIL_FROM?.trim();
  if (legacyKey && legacyFrom) add(legacyKey, legacyFrom);
  for (const entry of (process.env.RESEND_ACCOUNTS ?? '').split(/[;\n]+/)) {
    const i = entry.indexOf('|');
    if (i > 0) add(entry.slice(0, i).trim(), entry.slice(i + 1).trim());
  }
  return out;
}

/** Hesabın nə qədər kənarda saxlanacağı (ms). 0 = soyuma yoxdur (məs. alıcı ünvanı səhvdir). */
function mailCooldownMs(status: number, errName: string): number {
  if (status === 429) {
    if (errName === 'rate_limit_exceeded') return 10_000; // saniyəlik sürət limiti
    if (errName === 'daily_quota_exceeded') { // gündəlik kvota: UTC gecəyarısına qədər
      const now = Date.now(); const d = new Date(now);
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - now;
    }
    if (errName === 'monthly_quota_exceeded') return 6 * 3_600_000;
    return 5 * 60_000;
  }
  if (status === 401 || status === 403) return 15 * 60_000; // açar etibarsız və ya domen təsdiqlənməyib
  if (status >= 500 || status === 0) return 60_000;
  return 0;
}

const LOGO_URL = `${SITE_URL}/email-logo.png`;
const ORG_NAME = 'ADPU-nun nəzdində Azərbaycan Dövlət Pedaqoji Kolleci';
const DEPT_NAME = 'Sosial İş şöbəsi';
const BRAND = '#087a50';

interface EmailView {
  preheader: string;
  kicker: string;
  title: string;
  paragraphs: string[];
  action?: { label: string; url: string };
  code?: string;
  note?: string;
}

/** Rəsmi məktub şablonu: loqolu başlıq, məzmun, düymə, xəbərdarlıq qeydi, rəsmi altlıq. Cədvəl düzəni və inline CSS (e-poçt klientləri üçün). */
function renderEmail(v: EmailView): { html: string; text: string } {
  const solid = (c: string) => `background-color:${c};background-image:linear-gradient(${c},${c})`; // Gmail/Outlook qaranlıq rejimdə fonu çevirməsin
  const paras = v.paragraphs.map((p) => `<p class="lm-p" style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2b3a34;white-space:pre-wrap">${esc(p)}</p>`).join('');
  const code = v.code
    ? `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:10px auto 8px"><tr><td class="lm-code" align="center" bgcolor="#ecf7f1" style="padding:16px 22px 16px 32px;border:2px solid ${BRAND};border-radius:12px;${solid('#ecf7f1')}"><span class="lm-codetxt" style="display:block;font-family:Consolas,'SF Mono',Menlo,monospace;font-size:34px;line-height:1.2;font-weight:700;letter-spacing:10px;color:#075c40;white-space:nowrap;-webkit-user-select:all;user-select:all">${esc(v.code)}</span></td></tr></table>
<p style="margin:0 0 20px;text-align:center;font-size:12px;line-height:1.5;color:#6b7a73">Kodu kopyalamaq üçün üzərinə toxunub saxlayın (kompüterdə iki dəfə klikləyin).</p>`
    : '';
  const button = v.action
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 18px"><tr><td class="lm-btn" bgcolor="${BRAND}" style="border-radius:8px;${solid(BRAND)}"><a href="${esc(v.action.url)}" target="_blank" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px">${esc(v.action.label)}</a></td></tr></table>
<p style="margin:0 0 16px;font-size:12px;line-height:1.5;color:#6b7a73">Düymə işləmirsə, bu ünvanı brauzerin ünvan sətrinə köçürün:<br><a href="${esc(v.action.url)}" style="color:${BRAND};word-break:break-all">${esc(v.action.url)}</a></p>`
    : '';
  const note = v.note
    ? `<p class="lm-note" style="margin:0 0 6px;padding:12px 14px;border-left:3px solid #c9d6cf;${solid('#f6f8f7')};font-size:13px;line-height:1.5;color:#4a5a53">${esc(v.note)}</p>`
    : '';
  const html = `<!doctype html>
<html lang="az"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><style>:root{color-scheme:light only;supported-color-schemes:light only}body,.lm-page{background-color:#eef2f0!important}.lm-card{background-color:#ffffff!important}.lm-foot,.lm-note{background-color:#f6f8f7!important}.lm-code{background-color:#ecf7f1!important}.lm-h{color:#12201a!important}.lm-p{color:#2b3a34!important}.lm-codetxt{color:#075c40!important}.lm-btn{background-color:#087a50!important}.lm-btn a{color:#ffffff!important}@media (prefers-color-scheme:dark){body,.lm-page{background-color:#eef2f0!important}.lm-card{background-color:#ffffff!important}.lm-foot,.lm-note{background-color:#f6f8f7!important}.lm-code{background-color:#ecf7f1!important}.lm-h{color:#12201a!important}.lm-p{color:#2b3a34!important}.lm-codetxt{color:#075c40!important}.lm-btn{background-color:#087a50!important}.lm-btn a{color:#ffffff!important}}[data-ogsc] .lm-page{background-color:#eef2f0!important}[data-ogsc] .lm-card{background-color:#ffffff!important}[data-ogsc] .lm-h{color:#12201a!important}[data-ogsc] .lm-p{color:#2b3a34!important}</style><title>${esc(v.title)}</title></head>
<body class="lm-page" bgcolor="#eef2f0" style="margin:0;padding:0;${solid('#eef2f0')};font-family:'Segoe UI',Roboto,Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(v.preheader)}</div>
<table role="presentation" class="lm-page" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eef2f0" style="${solid('#eef2f0')}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" class="lm-card" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;${solid('#ffffff')};border:1px solid #d9e2dd;border-radius:12px;overflow:hidden">
<tr><td style="height:5px;background:${BRAND};font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:22px 32px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="88" valign="middle"><img src="${LOGO_URL}" width="80" height="80" alt="${esc(ORG_NAME)}" style="display:block;width:80px;height:80px;border:0"></td>
<td valign="middle" style="padding-left:16px"><div style="font-size:13px;font-weight:700;line-height:1.4;color:#075c40">${esc(ORG_NAME)}</div><div style="margin-top:2px;font-size:12px;color:#6b7a73">${esc(DEPT_NAME)}</div></td>
</tr></table></td></tr>
<tr><td style="padding:0 32px"><div style="height:1px;background:#e3ebe6;line-height:1px;font-size:0">&nbsp;</div></td></tr>
<tr><td style="padding:24px 32px 12px">
<div style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:1.5px;color:${BRAND}">${esc(v.kicker)}</div>
<h1 class="lm-h" style="margin:0 0 16px;font-size:21px;line-height:1.35;color:#12201a">${esc(v.title)}</h1>
${paras}${code}${button}${note}
</td></tr>
<tr><td class="lm-foot" bgcolor="#f6f8f7" style="padding:18px 32px 24px;${solid('#f6f8f7')};border-top:1px solid #e3ebe6;font-size:12px;line-height:1.6;color:#6b7a73">
Bu məktub <a href="${SITE_URL}" style="color:${BRAND}">sosial-is.info</a> saytı tərəfindən avtomatik göndərilib. Zəhmət olmasa cavab yazmayın.<br>
<strong style="color:#4a5a53">${esc(ORG_NAME)}</strong><br>${esc(DEPT_NAME)}
</td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    ORG_NAME, DEPT_NAME, '', v.kicker, v.title, '', ...v.paragraphs,
    ...(v.code ? ['', `Kod: ${v.code}`] : []),
    ...(v.action ? ['', `${v.action.label}: ${v.action.url}`] : []),
    ...(v.note ? ['', v.note] : []),
    '', '--', 'Bu məktub Sosial İş saytı tərəfindən avtomatik göndərilib. Cavab yazmayın.', SITE_URL,
  ].join('\n');
  return { html, text };
}

const EMAIL_KICKER: Record<string, string> = { message: 'YENİ MESAJ', reply: 'MESAJA CAVAB' };

/** 'skipped' = e-poçt konfiqurasiya olunmayıb və ya ünvan yoxdur (təkrar cəhd mənasızdır); 'failed' = bütün hesablar uğursuz oldu. */
async function sendEmail(to: string, n: Notification): Promise<'sent' | 'failed' | 'skipped'> {
  const accounts = mailAccounts();
  if (!accounts.length || !to) return 'skipped';
  const link = absolute(n.href);
  const { html, text } = renderEmail({
    preheader: n.body.slice(0, 110),
    kicker: EMAIL_KICKER[n.kind] ?? 'BİLDİRİŞ',
    title: n.title,
    paragraphs: [n.body],
    action: { label: 'Sosial İş-də aç', url: link },
    note: 'Bildiriş seçimlərini kabinetdə «Bildirişlər» bölməsindən dəyişə bilərsiniz.',
  });

  // Soyumada olmayanlar sıra ilə; hamısı soyumadadırsa, soyuma optimallaşdırmadır, bloklamır: hamısı yoxlanılır.
  const now = Date.now();
  const ready = accounts.filter((a) => (MAIL_COOLDOWN.get(a.apiKey) ?? 0) <= now);
  for (const a of (ready.length ? ready : accounts).slice(0, MAX_MAIL_ATTEMPTS)) {
    let status: number;
    let errName = '';
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${a.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: a.from, to: [to], subject: n.title.slice(0, 150), html, text }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = res.status;
      if (res.ok) return 'sent';
      errName = await res.json().then((d: { name?: unknown }) => (typeof d?.name === 'string' ? d.name : '')).catch(() => '');
    } catch { status = 0; }
    const wait = mailCooldownMs(status, errName);
    if (wait > 0) MAIL_COOLDOWN.set(a.apiKey, Date.now() + wait);
    console.error('notify: email failed', { account: a.label, status, error: errName || undefined, kind: n.kind });
  }
  return 'failed';
}

const SWEEP_MIN_AGE_MS = 2 * 60_000;
const SWEEP_MAX_AGE_MS = 24 * 3_600_000;
const SWEEP_BATCH = 20;

/** Bir bildirişi çatdırır. Kanal üzrə vəziyyət (push_done/email_done) saxlanılır: təkrar cəhd yalnız uğursuz kanalı işlədir, dublikat e-poçt getmir. */
async function deliver(cfg: { url: string; key: string }, id: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const rows = await sb<Notification[]>(cfg, `/rest/v1/notifications?id=eq.${id}&select=id,user_id,kind,title,body,href,delivered_at,push_done,email_done&limit=1`);
  const n = rows?.[0];
  if (!n) { console.error('notify: notification not found or database read failed'); return { status: 404, body: { error: 'not_found' } }; }
  if (n.delivered_at) return { status: 200, body: { ok: true, duplicate: true } };

  const now = new Date();
  const leaseUntil = new Date(now.getTime() + 60_000).toISOString();
  const claimed = await sb<{ id: string }[]>(cfg, `/rest/v1/notifications?id=eq.${id}&delivered_at=is.null&or=(processing_until.is.null,processing_until.lt.${encodeURIComponent(now.toISOString())})&select=id`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ processing_until: leaseUntil }),
  });
  if (!claimed) { console.error('notify: could not claim notification'); return { status: 502, body: { error: 'claim_failed' } }; }
  if (!claimed.length) return { status: 200, body: { ok: true, duplicate: true } };

  const prefs = (await sb<{ push_on: boolean; email_on: boolean }[]>(cfg, `/rest/v1/notification_prefs?user_id=eq.${n.user_id}&select=push_on,email_on&limit=1`))?.[0];
  const pushOn = prefs?.push_on ?? true;
  const emailOn = prefs?.email_on ?? true;

  let pushed = 0; let pushFailed = 0; let emailed = false; let emailFailed = false;
  if (pushOn && PUSH_KINDS.has(n.kind) && !n.push_done) {
    const subs = (await sb<Sub[]>(cfg, `/rest/v1/push_subscriptions?user_id=eq.${n.user_id}&select=id,endpoint,p256dh,auth`)) ?? [];
    if (!subs.length) console.error('notify: user has no push subscriptions');
    const result = await sendPush(cfg, n, subs);
    pushed = result.sent;
    pushFailed = result.failed;
  }
  if (emailOn && EMAIL_KINDS.has(n.kind) && !n.email_done) {
    const user = await sb<{ email?: string }>(cfg, `/auth/v1/admin/users/${n.user_id}`);
    const outcome = await sendEmail(user?.email ?? '', n);
    emailed = outcome === 'sent';
    emailFailed = outcome === 'failed';
  }
  const retry = pushFailed > 0 || emailFailed;
  await sb(cfg, `/rest/v1/notifications?id=eq.${id}`, {
    method: 'PATCH',
    body: JSON.stringify(retry
      ? { processing_until: null, delivered_at: null, push_done: pushFailed === 0 || !!n.push_done, email_done: !emailFailed || !!n.email_done }
      : { processing_until: null, delivered_at: new Date().toISOString() }),
  });
  return { status: 200, body: { ok: true, pushed, emailed, retry } };
}

/** Webhook-un itirdiyi və ya uğursuz qalan bildirişləri təkrar işlədir (planlı çağırış: .github/workflows/notify-sweep.yml). */
async function sweep(cfg: { url: string; key: string }): Promise<Response> {
  const now = Date.now();
  const before = encodeURIComponent(new Date(now - SWEEP_MIN_AGE_MS).toISOString());
  const after = encodeURIComponent(new Date(now - SWEEP_MAX_AGE_MS).toISOString());
  const rows = await sb<{ id: string }[]>(cfg, `/rest/v1/notifications?delivered_at=is.null&created_at=lt.${before}&created_at=gt.${after}&select=id&order=created_at.asc&limit=${SWEEP_BATCH}`);
  if (!rows) return json(502, { error: 'sweep_failed' });
  let processed = 0; let retry = 0;
  for (const r of rows) {
    if (!UUID_RE.test(r.id)) continue;
    const res = await deliver(cfg, r.id);
    if (res.status === 200 && !res.body.duplicate) { processed += 1; if (res.body.retry) retry += 1; }
  }
  return json(200, { ok: true, found: rows.length, processed, retry });
}

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.NOTIFY_WEBHOOK_SECRET?.trim();
  const cfg = supabaseConfig();
  if (!secret || !cfg) return json(503, { error: 'not_configured' });

  const given = request.headers.get('x-webhook-secret') ?? '';
  if (!given || !safeEqual(given, secret)) return json(401, { error: 'unauthorized' });

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json(413, { error: 'payload_too_large' });
  let parsed: { sweep?: unknown; record?: { id?: unknown } } | null;
  try { parsed = JSON.parse(raw) as typeof parsed; } catch { return json(400, { error: 'invalid_request' }); }
  if (parsed?.sweep === true) return sweep(cfg);
  const id = parsed?.record?.id;
  if (typeof id !== 'string' || !UUID_RE.test(id)) return json(400, { error: 'invalid_request' });

  const res = await deliver(cfg, id);
  return json(res.status, res.body);
}

export function GET(): Response {
  return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405, headers: { Allow: 'POST', 'Content-Type': 'application/json' } });
}
