/// <reference types="node" />
/**
 * Supabase Auth "Send Email Hook" — Vercel Function: POST /api/auth-email
 *
 * Qeydiyyat təsdiqi, şifrə bərpası, giriş keçidi, dəvət, e-poçt dəyişikliyi və təsdiq kodu məktublarını Supabase-in
 * öz SMTP-si əvəzinə bu endpoint göndərir: rəsmi şablon (loqo ilə) və Resend hesabları arasında sıra ilə keçid (rotasiya).
 *
 * Təhlükəsizlik:
 *   * Sorğu Standard Webhooks imzası (HMAC-SHA256, SEND_EMAIL_HOOK_SECRET) ilə yoxlanılır; vaxt tolerantlığı 5 dəqiqə.
 *     İmza səhv olarsa heç nə göndərilmir.
 *   * Token, e-poçt ünvanı və API açarları jurnala yazılmır.
 *   * Mətnlər HTML-escape edilir.
 *
 * Supabase hook cavabını gözləyir (təxminən 5 san), ona görə hər cəhd qısa müddətlidir və cəhd sayı azdır.
 * Bu fayl bilərəkdən özünə yetərlidir (nisbi import yoxdur), api/notify.ts kimi; mailer və şablon oradakı ilə eynidir.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const SITE_URL = 'https://sosial-is.info';
const TIMEOUT_MS = 2_500;
const MAX_MAIL_ATTEMPTS_AUTH = 3;
const MAX_BODY_BYTES = 50_000;
const TOLERANCE_S = 300;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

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
<p style="margin:0 0 6px;text-align:center;font-size:13px;color:#4a5a53">Your verification code: ${esc(v.code)}</p>
<p style="margin:0 0 20px;text-align:center;font-size:12px;line-height:1.5;color:#6b7a73">Kodu kopyalamaq üçün üzərinə toxunun (və ya toxunub saxlayın), sonra saytda xanalara toxunun, kod avtomatik yapışacaq.</p>`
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
    ...(v.code ? ['', `Your verification code: ${v.code}`, `Təsdiq kodu: ${v.code}`] : []),
    ...(v.action ? ['', `${v.action.label}: ${v.action.url}`] : []),
    ...(v.note ? ['', v.note] : []),
    '', '--', 'Bu məktub Sosial İş saytı tərəfindən avtomatik göndərilib. Cavab yazmayın.', SITE_URL,
  ].join('\n');
  return { html, text };
}

interface MailAccount { apiKey: string; from: string; label: string }

/** Limitə düşmüş/xətalı hesabların "soyuma" vaxtı (yaddaşda, instansa görə). Açar → bitmə vaxtı (ms). */
const MAIL_COOLDOWN = new Map<string, number>();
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


/** Standard Webhooks (https://www.standardwebhooks.com): imza = base64(HMAC-SHA256(`${id}.${timestamp}.${body}`)). */
function verifySignature(raw: string, headers: Headers, secret: string): boolean {
  const id = headers.get('webhook-id') ?? '';
  const ts = headers.get('webhook-timestamp') ?? '';
  const sigHeader = headers.get('webhook-signature') ?? '';
  if (!id || !ts || !sigHeader) return false;
  const seconds = Number(ts);
  if (!Number.isFinite(seconds) || Math.abs(Date.now() / 1000 - seconds) > TOLERANCE_S) return false;
  const key = Buffer.from(secret.replace(/^v1,/, '').replace(/^whsec_/, ''), 'base64');
  if (!key.length) return false;
  const expected = createHmac('sha256', key).update(`${id}.${ts}.${raw}`).digest();
  return sigHeader.split(' ').some((part) => {
    const [version, sig] = part.split(',');
    if (version !== 'v1' || !sig) return false;
    const given = Buffer.from(sig, 'base64');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

interface HookUser { email?: unknown; email_new?: unknown; new_email?: unknown }
interface HookEmailData {
  token?: unknown; token_hash?: unknown; token_new?: unknown; token_hash_new?: unknown;
  redirect_to?: unknown; email_action_type?: unknown;
}
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Target { to: string; hash: string; code: string }

/** email_change: Supabase-in tarixi adlandırması (token_hash_new = cari e-poçt üçün) nəzərə alınır. */
function targetsFor(type: string, user: HookUser, d: HookEmailData): Target[] {
  const email = str(user.email);
  const newEmail = str(user.email_new) || str(user.new_email);
  if (type !== 'email_change') return [{ to: email, hash: str(d.token_hash), code: str(d.token) }];
  const hash = str(d.token_hash);
  const hashNew = str(d.token_hash_new);
  if (hash && hashNew) return [{ to: email, hash: hashNew, code: str(d.token) }, { to: newEmail || email, hash, code: str(d.token_new) }];
  if (hash) return [{ to: newEmail || email, hash, code: str(d.token_new) || str(d.token) }];
  if (hashNew) return [{ to: email, hash: hashNew, code: str(d.token) }];
  return [];
}

const AUTH_PREHEADER = 'Sosial İş hesabınız üçün təhlükəsizlik məktubu.';
const IGNORE = 'Bu sorğunu siz göndərməmisinizsə, məktuba məhəl qoymayın.';

function authView(type: string, url: string, code: string, forNew: boolean): { subject: string; view: EmailView } | null {
  const base = { preheader: AUTH_PREHEADER };
  switch (type) {
    case 'signup':
      return { subject: `Sosial İş verification code: ${code}`, view: { ...base, preheader: `Your verification code is ${code}`, kicker: 'QEYDİYYATIN TƏSDİQİ', title: 'Təsdiq kodunuz',
        paragraphs: ['Sosial İş saytında qeydiyyatı tamamlamaq üçün aşağıdakı 6 rəqəmli kodu qeydiyyat səhifəsindəki sahəyə daxil edin.'], code,
        note: 'Bu kodu heç kimlə bölüşməyin. Qeydiyyat sizin tərəfinizdən edilməyibsə, məktuba məhəl qoymayın.' } };
    case 'recovery':
      return { subject: `Sosial İş verification code: ${code}`, view: { ...base, preheader: `Your verification code is ${code}`, kicker: 'ŞİFRƏNİN BƏRPASI', title: 'Şifrənizi yeniləyin',
        paragraphs: ['Hesabınız üçün şifrənin yenilənməsi tələb olunub. Yeni şifrə təyin etmək üçün aşağıdakı 6 rəqəmli kodu şifrə bərpası səhifəsindəki sahəyə daxil edin.'], code,
        note: `Bu kodu heç kimlə bölüşməyin. ${IGNORE} Şifrəniz dəyişməyəcək.` } };
    case 'magiclink':
    case 'email':
      return { subject: 'Sosial İş: giriş keçidi', view: { ...base, kicker: 'GİRİŞ KEÇİDİ', title: 'Hesabınıza daxil olun',
        paragraphs: ['Sosial İş hesabınıza daxil olmaq üçün aşağıdakı düyməyə basın.'], action: { label: 'Daxil ol', url }, ...(code ? { code } : {}),
        note: IGNORE } };
    case 'invite':
      return { subject: 'Sosial İş: dəvət', view: { ...base, kicker: 'DƏVƏT', title: 'Sosial İş saytına dəvət olunmusunuz',
        paragraphs: ['Dəvəti qəbul edib hesabınızı yaratmaq üçün aşağıdakı düyməyə basın.'], action: { label: 'Dəvəti qəbul et', url },
        note: 'Bu dəvət sizə aid deyilsə, məktuba məhəl qoymayın.' } };
    case 'email_change':
      return { subject: 'Sosial İş: e-poçt dəyişikliyinin təsdiqi', view: { ...base, kicker: 'E-POÇT DƏYİŞİKLİYİ', title: 'E-poçt ünvanının dəyişdirilməsini təsdiqləyin',
        paragraphs: [forNew ? 'Bu e-poçt ünvanı Sosial İş hesabının yeni ünvanı kimi göstərilib. Dəyişikliyi təsdiqləmək üçün düyməyə basın.'
          : 'Hesabınızın e-poçt ünvanının dəyişdirilməsi üçün sorğu göndərilib. Dəyişikliyi təsdiqləmək üçün düyməyə basın.'],
        action: { label: 'Dəyişikliyi təsdiqlə', url }, note: `${IGNORE} E-poçt ünvanınız dəyişməyəcək.` } };
    case 'reauthentication':
      return { subject: `Sosial İş verification code: ${code}`, view: { ...base, preheader: `Your verification code is ${code}`, kicker: 'TƏSDİQ KODU', title: 'Təsdiq kodunuz',
        paragraphs: ['Əməliyyatı təsdiqləmək üçün aşağıdakı kodu daxil edin.'], code,
        note: 'Bu kodu heç kimlə bölüşməyin. Siz tələb etməmisinizsə, məktuba məhəl qoymayın.' } };
    default:
      return null;
  }
}

/** Bütün hesablar uğursuzdursa false. Sıra, soyuma və cəhd limiti notify.ts ilə eynidir (hook vaxtı qısa olduğundan cəhd sayı azdır). */
async function sendMail(to: string, subject: string, html: string, text: string): Promise<boolean> {
  const accounts = mailAccounts();
  if (!accounts.length || !to) return false;
  const now = Date.now();
  const ready = accounts.filter((a) => (MAIL_COOLDOWN.get(a.apiKey) ?? 0) <= now);
  for (const a of (ready.length ? ready : accounts).slice(0, MAX_MAIL_ATTEMPTS_AUTH)) {
    let status = 0;
    let errName = '';
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${a.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: a.from, to: [to], subject, html, text }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = res.status;
      if (res.ok) return true;
      errName = await res.json().then((d: { name?: unknown }) => (typeof d?.name === 'string' ? d.name : '')).catch(() => '');
    } catch { status = 0; }
    const wait = mailCooldownMs(status, errName);
    if (wait > 0) MAIL_COOLDOWN.set(a.apiKey, Date.now() + wait);
    console.error('auth-email: send failed', { account: a.label, status, error: errName || undefined });
  }
  return false;
}

const hookError = (status: number, message: string) => json(status, { error: { http_code: status, message } });

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.SEND_EMAIL_HOOK_SECRET?.trim();
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  if (!secret || !supabaseUrl) return hookError(503, 'not_configured');

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return hookError(413, 'payload_too_large');
  if (!verifySignature(raw, request.headers, secret)) return hookError(401, 'unauthorized');

  let payload: { user?: HookUser; email_data?: HookEmailData };
  try { payload = JSON.parse(raw) as typeof payload; } catch { return hookError(400, 'invalid_request'); }
  const user = payload.user;
  const data = payload.email_data;
  if (!user || !data) return hookError(400, 'invalid_request');
  const type = str(data.email_action_type);

  const targets = targetsFor(type, user, data).filter((t) => EMAIL_RE.test(t.to));
  if (!targets.length || (type !== 'reauthentication' && targets.some((t) => !t.hash)) || ((type === 'reauthentication' || type === 'signup' || type === 'recovery') && !targets[0].code)) {
    return hookError(400, 'invalid_request');
  }

  const results = await Promise.all(targets.map(async (t, i) => {
    const verify = new URLSearchParams({ token: t.hash, type, redirect_to: str(data.redirect_to) });
    const url = `${supabaseUrl}/auth/v1/verify?${verify.toString()}`;
    const built = authView(type, url, t.code, i === 1 || (targets.length === 1 && type === 'email_change' && t.to !== str(user.email)));
    if (!built) return null;
    const { html, text } = renderEmail(built.view);
    return sendMail(t.to, built.subject, html, text);
  }));
  if (results.some((r) => r === null)) return hookError(400, 'unsupported_email_type');
  if (results.some((r) => r === false)) return hookError(500, 'E-poçt göndərilə bilmədi. Bir az sonra yenidən cəhd edin.');
  return json(200, {});
}

export function GET(): Response { return new Response(null, { status: 405, headers: { Allow: 'POST' } }); }
