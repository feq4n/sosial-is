import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '../api/guest-message';

const ORIGIN = 'https://sosial-is.test';
const SERVICE_KEY = 'service-role-secret-for-tests';
const RECIPIENT = '8f14e45f-ceea-467f-a0e6-1f6b0a9a3c11';

function req(body: unknown, init: { ip?: string; headers?: Record<string, string>; raw?: string } = {}) {
  const headers: Record<string, string> = { 'content-type': 'application/json', origin: ORIGIN, ...init.headers };
  if (init.ip) headers['x-vercel-forwarded-for'] = init.ip;
  return new Request(`${ORIGIN}/api/guest-message`, { method: 'POST', headers, body: init.raw ?? JSON.stringify(body) });
}

const staff = (over: Record<string, unknown> = {}) => ({
  kind: 'staff_message',
  recipientId: RECIPIENT,
  senderName: 'Fəqan Gəraylı',
  senderGroup: 'KŞATS 25/01',
  subject: 'Dərs cədvəli',
  message: 'Salam, dərs cədvəli ilə bağlı sualım var.',
  ...over,
});

const contact = (over: Record<string, unknown> = {}) => ({
  kind: 'contact',
  name: 'Fəqan Gəraylı',
  email: 'faqan@test.az',
  subject: 'Sual',
  message: 'Salam, sualım var və cavab gözləyirəm.',
  ...over,
});

interface FetchCall { url: string; init: RequestInit }
let calls: FetchCall[];
let rpcResponse: () => Response;

const rpcBody = () => JSON.parse(String(calls[0].init.body)) as Record<string, unknown>;

beforeEach(() => {
  calls = [];
  process.env.SUPABASE_URL = 'https://proj.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_KEY;
  delete process.env.IP_HASH_SALT;
  delete process.env.CHAT_ALLOWED_ORIGINS;
  delete process.env.TURNSTILE_SECRET_KEY;
  rpcResponse = () => new Response('"00000000-0000-4000-8000-000000000001"', { status: 200 });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return rpcResponse();
  }));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('POST /api/guest-message: qonaq mesajı', () => {
  it('düzgün mesaj send_guest_staff_message RPC-sinə service_role ilə ötürülür, IP xam şəkildə getmir', async () => {
    const res = await POST(req(staff(), { ip: '203.0.113.10' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://proj.supabase.co/rest/v1/rpc/send_guest_staff_message');
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.apikey).toBe(SERVICE_KEY);
    expect(headers.Authorization).toBe(`Bearer ${SERVICE_KEY}`);
    const body = rpcBody();
    expect(body).toMatchObject({ p_recipient_id: RECIPIENT, p_subject: 'Dərs cədvəli', p_sender_name: 'Fəqan Gəraylı', p_sender_group: 'KŞATS 25/01' });
    expect(body.p_client_key).toMatch(/^ip:[0-9a-f]{32}$/);
    expect(JSON.stringify(body)).not.toContain('203.0.113.10');
    expect(Object.keys(body)).not.toContain('p_sender_id');
  });

  it('eyni IP həmişə eyni açar, fərqli IP fərqli açar verir; ad dəyişməklə açar dəyişmir', async () => {
    await POST(req(staff(), { ip: '203.0.113.10' }));
    await POST(req(staff({ senderName: 'Başqa Ad', senderGroup: 'Başqa Qrup' }), { ip: '203.0.113.10' }));
    await POST(req(staff(), { ip: '203.0.113.11' }));
    const keys = calls.map((c) => (JSON.parse(String(c.init.body)) as Record<string, string>).p_client_key);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it('IP x-vercel-forwarded-for başlığından götürülür, müştərinin x-forwarded-for dəyərinə üstünlük verilir', async () => {
    await POST(req(staff(), { ip: '203.0.113.10', headers: { 'x-forwarded-for': '198.51.100.7' } }));
    await POST(req(staff(), { ip: '203.0.113.10', headers: { 'x-forwarded-for': '198.51.100.8' } }));
    const keys = calls.map((c) => (JSON.parse(String(c.init.body)) as Record<string, string>).p_client_key);
    expect(keys[0]).toBe(keys[1]);
  });

  it('IP_HASH_SALT açarı dəyişir', async () => {
    await POST(req(staff(), { ip: '203.0.113.10' }));
    process.env.IP_HASH_SALT = 'other-salt';
    await POST(req(staff(), { ip: '203.0.113.10' }));
    const keys = calls.map((c) => (JSON.parse(String(c.init.body)) as Record<string, string>).p_client_key);
    expect(keys[0]).not.toBe(keys[1]);
  });

  it('boşluqlar normallaşır, idarəedici simvollar təmizlənir', async () => {
    await POST(req(staff({ senderName: '  Fəqan \n  Gəraylı\u0000 ', subject: '  Dərs   cədvəli ' }), { ip: '203.0.113.10' }));
    expect(rpcBody()).toMatchObject({ p_sender_name: 'Fəqan Gəraylı', p_subject: 'Dərs cədvəli' });
  });

  it.each([
    ['alıcı UUID deyil', { recipientId: 'abc' }],
    ['ad boşdur', { senderName: '   ' }],
    ['ad çox uzundur', { senderName: 'a'.repeat(101) }],
    ['qrup boşdur', { senderGroup: '' }],
    ['qrup çox uzundur', { senderGroup: 'a'.repeat(51) }],
    ['mövzu çox qısadır', { subject: 'ab' }],
    ['mövzu çox uzundur', { subject: 'a'.repeat(151) }],
    ['mesaj çox qısadır', { message: 'abc' }],
    ['mesaj çox uzundur', { message: 'a'.repeat(3001) }],
    ['ad mətn deyil', { senderName: 123 }],
  ])('%s: 400 qaytarır və verilənlər bazasına müraciət etmir', async (_l, over) => {
    const res = await POST(req(staff(over), { ip: '203.0.113.10' }));
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});

describe('POST /api/guest-message: əlaqə mesajı', () => {
  it('submit_contact_message RPC-sinə ötürülür', async () => {
    const res = await POST(req(contact(), { ip: '203.0.113.20' }));
    expect(res.status).toBe(200);
    expect(calls[0].url).toBe('https://proj.supabase.co/rest/v1/rpc/submit_contact_message');
    expect(rpcBody()).toMatchObject({ p_name: 'Fəqan Gəraylı', p_email: 'faqan@test.az', p_subject: 'Sual' });
    expect(rpcBody().p_client_key).toMatch(/^ip:[0-9a-f]{32}$/);
  });

  it.each([
    ['yanlış e-poçt', { email: 'yanlis' }],
    ['ad çox qısadır', { name: 'A' }],
    ['mesaj 10 simvoldan qısadır', { message: 'qısa' }],
    ['mövzu çox qısadır', { subject: 'ab' }],
  ])('%s: 400', async (_l, over) => {
    const res = await POST(req(contact(over), { ip: '203.0.113.20' }));
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});

describe('POST /api/guest-message: honeypot', () => {
  it('honeypot doldurulubsa mesaj qəbul edilmir, amma uğurlu cavab qaytarılır', async () => {
    const res = await POST(req({ ...staff(), website: 'https://spam.example' }, { ip: '203.0.113.30' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(calls).toHaveLength(0);
  });

  it('əlaqə mesajında da honeypot işləyir', async () => {
    const res = await POST(req({ ...contact(), website: 'x' }, { ip: '203.0.113.30' }));
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(0);
  });

  it('boş honeypot mesajı normal göndərir', async () => {
    const res = await POST(req({ ...staff(), website: '' }, { ip: '203.0.113.30' }));
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(1);
  });
});

describe('POST /api/guest-message: limit və xətalar', () => {
  it('verilənlər bazası limiti aşıbsa 429 və Retry-After qaytarır', async () => {
    rpcResponse = () => new Response(JSON.stringify({ code: 'P0001', message: 'message-rate-limit' }), { status: 400 });
    const res = await POST(req(staff(), { ip: '203.0.113.40' }));
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('900');
    expect((await res.json()).error.code).toBe('rate_limited');
  });

  it('54000 xəta kodu da 429 sayılır', async () => {
    rpcResponse = () => new Response(JSON.stringify({ code: '54000', message: 'x' }), { status: 400 });
    expect((await POST(req(staff(), { ip: '203.0.113.40' }))).status).toBe(429);
  });

  it('yanlış alıcı və ya göndərən xətası 400 olur', async () => {
    rpcResponse = () => new Response(JSON.stringify({ code: 'P0001', message: 'invalid-recipient' }), { status: 400 });
    expect((await POST(req(staff(), { ip: '203.0.113.41' }))).status).toBe(400);
  });

  it('gözlənilməz DB xətası 502 qaytarır və cavabda açar və ya daxili məlumat olmur', async () => {
    rpcResponse = () => new Response(JSON.stringify({ code: 'XX000', message: `secret ${SERVICE_KEY}` }), { status: 500 });
    const res = await POST(req(staff(), { ip: '203.0.113.42' }));
    expect(res.status).toBe(502);
    const text = await res.text();
    expect(text).not.toContain(SERVICE_KEY);
    expect(text).not.toContain('XX000');
  });

  it('şəbəkə xətası 502 qaytarır', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('boom'); }));
    expect((await POST(req(staff(), { ip: '203.0.113.43' }))).status).toBe(502);
  });

  it('service_role açarı yoxdursa 503', async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect((await POST(req(staff(), { ip: '203.0.113.44' }))).status).toBe(503);
  });

  it('sb_secret_ açarı yalnız apikey başlığında gedir', async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test';
    await POST(req(staff(), { ip: '203.0.113.45' }));
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.apikey).toBe('sb_secret_test');
    expect(headers.Authorization).toBeUndefined();
  });
});

describe('POST /api/guest-message: sorğu yoxlaması', () => {
  it('başqa Origin rədd edilir', async () => {
    const res = await POST(req(staff(), { headers: { origin: 'https://evil.example' } }));
    expect(res.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('CHAT_ALLOWED_ORIGINS-dəki Origin qəbul edilir', async () => {
    process.env.CHAT_ALLOWED_ORIGINS = 'https://other.example';
    expect((await POST(req(staff(), { headers: { origin: 'https://other.example' } }))).status).toBe(200);
  });

  it('JSON olmayan content-type 415', async () => {
    const res = await POST(req(staff(), { headers: { 'content-type': 'text/plain' } }));
    expect(res.status).toBe(415);
  });

  it('böyük gövdə 413', async () => {
    const res = await POST(req(staff({ message: 'a'.repeat(20_000) })));
    expect(res.status).toBe(413);
    expect(calls).toHaveLength(0);
  });

  it('yanlış JSON və massiv 400', async () => {
    expect((await POST(req(null, { raw: '{bad' }))).status).toBe(400);
    expect((await POST(req([]))).status).toBe(400);
  });

  it('naməlum kind 400', async () => {
    expect((await POST(req({ ...staff(), kind: 'other' }))).status).toBe(400);
    expect((await POST(req({ ...staff(), kind: undefined }))).status).toBe(400);
  });

  it('cavablar keşlənmir; GET 405', async () => {
    const res = await POST(req(staff(), { ip: '203.0.113.50' }));
    expect(res.headers.get('cache-control')).toBe('no-store');
    const get = GET();
    expect(get.status).toBe(405);
    expect(get.headers.get('allow')).toBe('POST');
  });
});

describe('POST /api/guest-message: Cloudflare Turnstile', () => {
  const VERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
  const withSecret = (verify: () => Response) => {
    process.env.TURNSTILE_SECRET_KEY = 'turnstile-secret';
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), init });
      return String(url) === VERIFY ? verify() : rpcResponse();
    }));
  };

  it('secret təyin olunmayıbsa CAPTCHA tələb olunmur', async () => {
    const res = await POST(req(staff(), { ip: '203.0.113.30' }));
    expect(res.status).toBe(200);
    expect(calls.some((c) => c.url === VERIFY)).toBe(false);
  });

  it('token yoxdursa 400 captcha_failed və verilənlər bazasına müraciət yoxdur', async () => {
    withSecret(() => Response.json({ success: true }));
    const res = await POST(req(staff(), { ip: '203.0.113.30' }));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('captcha_failed');
    expect(calls).toHaveLength(0);
  });

  it('Cloudflare success:false qaytarırsa rədd edilir', async () => {
    withSecret(() => Response.json({ success: false, 'error-codes': ['invalid-input-response'] }));
    const res = await POST(req(staff({ captchaToken: 'x'.repeat(40) }), { ip: '203.0.113.30' }));
    expect(res.status).toBe(400);
    expect(calls.filter((c) => c.url.includes('/rpc/'))).toHaveLength(0);
  });

  it('Cloudflare əlçatmazdırsa rədd edilir (fail-closed)', async () => {
    withSecret(() => new Response('', { status: 500 }));
    const res = await POST(req(staff({ captchaToken: 'x'.repeat(40) }), { ip: '203.0.113.30' }));
    expect(res.status).toBe(400);
  });

  it('etibarlı token ilə mesaj göndərilir; secret və IP siteverify-a gedir', async () => {
    withSecret(() => Response.json({ success: true }));
    const res = await POST(req(contact({ captchaToken: 'x'.repeat(40) }), { ip: '203.0.113.30' }));
    expect(res.status).toBe(200);
    const verify = calls.find((c) => c.url === VERIFY)!;
    const form = verify.init.body as URLSearchParams;
    expect(form.get('secret')).toBe('turnstile-secret');
    expect(form.get('remoteip')).toBe('203.0.113.30');
    expect(calls.some((c) => c.url.endsWith('/rpc/submit_contact_message'))).toBe(true);
  });
});
