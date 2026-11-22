// @vitest-environment node
import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '../api/auth-email';

const SECRET_BYTES = 'super-secret-bytes-for-tests-1234';
const SECRET = `v1,whsec_${Buffer.from(SECRET_BYTES).toString('base64')}`;
const SUPABASE = 'https://proj.supabase.co';
const REDIRECT = 'https://sosial-is.info/login';
const LOGO = 'https://sosial-is.info/email-logo.png';

function signed(body: unknown, over: { ts?: number; sig?: string; raw?: string } = {}) {
  const raw = over.raw ?? JSON.stringify(body);
  const ts = String(over.ts ?? Math.floor(Date.now() / 1000));
  const id = 'msg_test_1';
  const sig = over.sig ?? `v1,${createHmac('sha256', Buffer.from(SECRET_BYTES)).update(`${id}.${ts}.${raw}`).digest('base64')}`;
  return new Request('https://sosial-is.test/api/auth-email', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': sig },
    body: raw,
  });
}

const hook = (type: string, over: Record<string, unknown> = {}, user: Record<string, unknown> = {}) => ({
  user: { email: 'stu@example.com', ...user },
  email_data: { token: '123456', token_hash: 'HASH1', redirect_to: REDIRECT, email_action_type: type, site_url: 'https://sosial-is.info', token_new: '', token_hash_new: '', ...over },
});

interface Sent { key: string; from: string; to: string[]; subject: string; html: string; text: string }
let sent: Sent[];
let fail: Record<string, number>;

beforeEach(() => {
  process.env.SEND_EMAIL_HOOK_SECRET = SECRET;
  process.env.SUPABASE_URL = SUPABASE;
  delete process.env.RESEND_API_KEY; delete process.env.NOTIFY_EMAIL_FROM;
  process.env.RESEND_ACCOUNTS = 're_ok1|mail.sosial-is.info';
  sent = []; fail = {};
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    if (!String(url).startsWith('https://api.resend.com/emails')) return new Response('{}', { status: 404 });
    const key = (init.headers as Record<string, string>).Authorization.replace('Bearer ', '');
    if (fail[key]) return new Response(JSON.stringify({ name: 'daily_quota_exceeded' }), { status: fail[key] });
    sent.push({ key, ...(JSON.parse(String(init.body)) as Omit<Sent, 'key'>) });
    return new Response(JSON.stringify({ id: 'e1' }), { status: 200 });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('POST /api/auth-email: imza və konfiqurasiya', () => {
  it('secret təyin olunmayıbsa 503', async () => {
    delete process.env.SEND_EMAIL_HOOK_SECRET;
    expect((await POST(signed(hook('signup')))).status).toBe(503);
    expect(sent).toHaveLength(0);
  });

  it('imza səhvdirsə 401 və məktub göndərilmir', async () => {
    const res = await POST(signed(hook('signup'), { sig: 'v1,AAAA' }));
    expect(res.status).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it('imza başlığı yoxdursa 401', async () => {
    const res = await POST(new Request('https://sosial-is.test/api/auth-email', { method: 'POST', body: JSON.stringify(hook('signup')) }));
    expect(res.status).toBe(401);
  });

  it('köhnə vaxt damğası (təkrar hücum) 401', async () => {
    const res = await POST(signed(hook('signup'), { ts: Math.floor(Date.now() / 1000) - 3600 }));
    expect(res.status).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it('başqa secret ilə imzalanmış sorğu rədd edilir', async () => {
    process.env.SEND_EMAIL_HOOK_SECRET = `v1,whsec_${Buffer.from('other-secret').toString('base64')}`;
    expect((await POST(signed(hook('signup')))).status).toBe(401);
  });

  it('imza düzgün, gövdə JSON deyilsə 400', async () => {
    expect((await POST(signed(null, { raw: 'not json' }))).status).toBe(400);
  });

  it('GET 405', () => { expect(GET().status).toBe(405); });
});

describe('POST /api/auth-email: məktublar', () => {
  it('signup: 6 rəqəmli kod göndərilir (keçid yoxdur); rəsmi şablon və loqo var', async () => {
    const res = await POST(signed(hook('signup')));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({});
    expect(sent).toHaveLength(1);
    const m = sent[0];
    expect(m.to).toEqual(['stu@example.com']);
    expect(m.from).toBe('Sosial İş <noreply@mail.sosial-is.info>');
    expect(m.subject).toBe('Sosial İş: qeydiyyat təsdiq kodu');
    expect(m.text).toContain('Kod: 123456');
    expect(m.html).toContain('123456');
    expect(m.html).not.toContain('/auth/v1/verify');
    expect(m.text).not.toContain('HASH1');
    expect(m.html).toContain(LOGO);
    expect(m.html).toContain('ADPU-nun nəzdində Azərbaycan Dövlət Pedaqoji Kolleci');
    expect(m.html).toContain('lang="az"');
    expect(m.text).toContain('Sosial İş şöbəsi');
  });

  it('signup: kod yoxdursa 400', async () => {
    expect((await POST(signed(hook('signup', { token: '' })))).status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it('recovery: şifrə bərpası məktubu (yalnız 6 rəqəmli kod, keçid yoxdur)', async () => {
    await POST(signed(hook('recovery')));
    expect(sent[0].subject).toBe('Sosial İş: şifrənin bərpası');
    expect(sent[0].text).toContain('Kod: 123456');
    expect(sent[0].html).toContain('123456');
    expect(sent[0].html).not.toContain('/auth/v1/verify');
    expect(sent[0].text).not.toContain('HASH1');
  });

  it('recovery: kod yoxdursa 400', async () => {
    expect((await POST(signed(hook('recovery', { token: '' })))).status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it('reauthentication: yalnız kod, keçid yoxdur', async () => {
    await POST(signed(hook('reauthentication', { token_hash: '' })));
    expect(sent[0].text).toContain('Kod: 123456');
    expect(sent[0].html).toContain('123456');
    expect(sent[0].html).not.toContain('/auth/v1/verify');
  });

  it('email_change (təhlükəsiz rejim): iki məktub, hər biri öz ünvanına və öz hash-i ilə', async () => {
    const res = await POST(signed(hook('email_change', { token: 'C1', token_hash: 'HNEWMAIL', token_new: 'C2', token_hash_new: 'HCURRENT' }, { email: 'old@example.com', email_new: 'new@example.com' })));
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(2);
    const toOld = sent.find((m) => m.to[0] === 'old@example.com')!;
    const toNew = sent.find((m) => m.to[0] === 'new@example.com')!;
    expect(toOld.text).toContain('token=HCURRENT');
    expect(toNew.text).toContain('token=HNEWMAIL');
  });

  it('email_change (tək hash): yeni ünvana göndərilir', async () => {
    await POST(signed(hook('email_change', { token_hash: 'HNEWMAIL', token_new: 'C2' }, { email: 'old@example.com', email_new: 'new@example.com' })));
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toEqual(['new@example.com']);
  });

  it('dəstəklənməyən növ 400, məktub yoxdur', async () => {
    const res = await POST(signed(hook('something_new')));
    expect(res.status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it('etibarsız alıcı ünvanı 400', async () => {
    expect((await POST(signed(hook('signup', {}, { email: 'bad' })))).status).toBe(400);
  });
});

describe('POST /api/auth-email: Resend rotasiyası', () => {
  it('birinci hesab limitdə olduqda növbətisi öz domenindən göndərir', async () => {
    process.env.RESEND_ACCOUNTS = 're_r1|mail.sosial-is.info;re_r2|mail1.sosial-is.info';
    fail = { re_r1: 429 };
    const res = await POST(signed(hook('signup')));
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].key).toBe('re_r2');
    expect(sent[0].from).toBe('Sosial İş <noreply@mail1.sosial-is.info>');
  });

  it('bütün hesablar uğursuzdursa 500 qaytarır, jurnalda token/ünvan/açar yoxdur', async () => {
    process.env.RESEND_ACCOUNTS = 're_s1|mail.sosial-is.info;re_s2|mail1.sosial-is.info';
    fail = { re_s1: 500, re_s2: 429 };
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await POST(signed(hook('signup')));
    expect(res.status).toBe(500);
    expect(((await res.json()) as { error: { http_code: number } }).error.http_code).toBe(500);
    const logged = JSON.stringify(err.mock.calls);
    for (const secret of ['123456', 'HASH1', 'stu@example.com', 're_s1', 're_s2']) expect(logged).not.toContain(secret);
  });

  it('hesab konfiqurasiya olunmayıbsa 500 (səssiz uğur yoxdur)', async () => {
    delete process.env.RESEND_ACCOUNTS;
    expect((await POST(signed(hook('signup')))).status).toBe(500);
  });
});
