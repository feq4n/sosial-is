// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sendNotification = vi.fn();
vi.mock('web-push', () => ({ default: { sendNotification: (...a: unknown[]) => sendNotification(...a) } }));

import { GET, POST } from '../api/notify';

const SECRET = 'test-webhook-secret-123';
const NID = '11111111-1111-4111-8111-111111111111';
const UID = '22222222-2222-4222-8222-222222222222';

const req = (body: unknown, headers: Record<string, string> = { 'x-webhook-secret': SECRET }) =>
  new Request('https://sosial-is.test/api/notify', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

let notif: Record<string, unknown> | null;
let prefs: Record<string, unknown>[];
let subs: Record<string, unknown>[];
let calls: { url: string; init?: RequestInit }[];

beforeEach(() => {
  process.env.NOTIFY_WEBHOOK_SECRET = SECRET;
  process.env.SUPABASE_URL = 'https://proj.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-xyz';
  process.env.VAPID_PUBLIC_KEY = 'pub'; process.env.VAPID_PRIVATE_KEY = 'priv';
  process.env.RESEND_API_KEY = 're_test'; process.env.NOTIFY_EMAIL_FROM = 'Sosial İş <noreply@sosial-is.info>';
  delete process.env.RESEND_ACCOUNTS; delete process.env.NOTIFY_EMAIL_FROM_NAME; delete process.env.NOTIFY_EMAIL_LOCAL;
  notif = { id: NID, user_id: UID, kind: 'reply', title: 'Yeni cavab: Elnur', body: '<b>Salam</b>', href: '/dashboard/messages' };
  prefs = []; subs = [{ id: 's1', endpoint: 'https://push.example/1', p256dh: 'k', auth: 'a' }]; calls = [];
  sendNotification.mockReset(); sendNotification.mockResolvedValue({});
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    if (url.includes('/rest/v1/notifications?') && init?.method === 'PATCH') {
      if (!notif) return ok([]);
      const patch = JSON.parse(String(init.body)) as { delivered_at?: string | null; processing_until?: string | null };
      if (url.includes('select=id')) {
        if (notif.delivered_at || (typeof notif.processing_until === 'string' && new Date(notif.processing_until) > new Date())) return ok([]);
        notif = { ...notif, processing_until: patch.processing_until };
        return ok([{ id: NID }]);
      }
      notif = { ...notif, ...patch };
      return ok(null);
    }
    if (url.includes('/rest/v1/notifications?')) return ok(notif ? [notif] : []);
    if (url.includes('/rest/v1/notification_prefs?')) return ok(prefs);
    if (url.includes('/rest/v1/push_subscriptions?user_id')) return ok(subs);
    if (url.includes('/rest/v1/push_subscriptions?id')) return new Response(null, { status: 204 });
    if (url.includes('/auth/v1/admin/users/')) return ok({ email: 'stu@example.com' });
    if (url.startsWith('https://api.resend.com/emails')) return ok({ id: 'e1' });
    return new Response('{}', { status: 404 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('POST /api/notify: təkrar webhook', () => {
  it('eyni bildiriş üçün ikinci çağırış dublikat push və e-poçt göndərmir', async () => {
    const first = await (await POST(req({ record: { id: NID } }))).json();
    expect(first).toEqual({ ok: true, pushed: 1, emailed: true, retry: false });
    expect(notif!.delivered_at).toBeTruthy();
    sendNotification.mockClear();
    calls.length = 0;
    const second = await (await POST(req({ record: { id: NID } }))).json();
    expect(second).toEqual({ ok: true, duplicate: true });
    expect(sendNotification).not.toHaveBeenCalled();
    expect(calls.some((c) => c.url.includes('resend'))).toBe(false);
  });

  it('artıq çatdırılmış (delivered_at dolu) bildiriş heç nə göndərmir və claim cəhdi etmir', async () => {
    notif = { ...notif!, delivered_at: '2026-11-01T10:00:00Z' };
    const body = await (await POST(req({ record: { id: NID } }))).json();
    expect(body).toEqual({ ok: true, duplicate: true });
    expect(sendNotification).not.toHaveBeenCalled();
    expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(false);
  });

  it('paralel iki çağırışdan yalnız biri göndərir (claim yarışı)', async () => {
    const [a, b] = await Promise.all([POST(req({ record: { id: NID } })), POST(req({ record: { id: NID } }))]);
    const bodies = [await a.json(), await b.json()];
    expect(bodies.filter((x) => x.duplicate).length).toBe(1);
    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

  it('heç nə çatdırılmayıbsa claim buraxılır ki, webhook təkrarı yenidən cəhd edə bilsin', async () => {
    sendNotification.mockRejectedValue(Object.assign(new Error('boom'), { statusCode: 500 }));
    notif = { ...notif!, kind: 'form', href: '/f/x' };
    const body = await (await POST(req({ record: { id: NID } }))).json();
    expect(body).toMatchObject({ pushed: 0, emailed: false });
    expect(notif!.delivered_at).toBeNull();
    expect(notif!.processing_until).toBeNull();
  });

  it('claim zamanı verilənlər bazası xətası 502 qaytarır və heç nə göndərmir', async () => {
    const base = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => (init?.method === 'PATCH' ? new Response('boom', { status: 500 }) : base(url, init))));
    const res = await POST(req({ record: { id: NID } }));
    expect(res.status).toBe(502);
    expect(sendNotification).not.toHaveBeenCalled();
  });
});

describe('POST /api/notify', () => {
  it('gizli başlıq olmadan və ya səhv başlıqla 401 qaytarır, heç nə göndərilmir', async () => {
    expect((await POST(req({ record: { id: NID } }, {}))).status).toBe(401);
    expect((await POST(req({ record: { id: NID } }, { 'x-webhook-secret': 'wrong' }))).status).toBe(401);
    expect(sendNotification).not.toHaveBeenCalled();
    expect(calls).toHaveLength(0);
  });

  it('konfiqurasiya yoxdursa 503', async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect((await POST(req({ record: { id: NID } }))).status).toBe(503);
  });

  it('etibarsız id üçün 400, tapılmayan sətir üçün 404', async () => {
    expect((await POST(req({ record: { id: 'not-a-uuid' } }))).status).toBe(400);
    notif = null;
    expect((await POST(req({ record: { id: NID } }))).status).toBe(404);
  });

  it('reply: push və e-poçt göndərilir; e-poçtda HTML escape olunur, gövdədəki məzmuna güvənilmir', async () => {
    const res = await POST(req({ record: { id: NID, title: 'SAXTA', user_id: 'other' } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, pushed: 1, emailed: true, retry: false });
    const payload = JSON.parse(sendNotification.mock.calls[0][1] as string);
    expect(payload.title).toBe('Yeni cavab: Elnur');
    expect(payload.url).toBe('https://sosial-is.info/dashboard/messages');
    const mail = calls.find((c) => c.url.includes('resend'))!;
    const sent = JSON.parse(String(mail.init!.body));
    expect(sent.to).toEqual(['stu@example.com']);
    expect(sent.html).toContain('&lt;b&gt;Salam&lt;/b&gt;');
    expect(sent.html).not.toContain('<b>Salam</b>');
    // service_role açarı yalnız Supabase-ə gedir, Resend-ə yox
    expect((mail.init!.headers as Record<string, string>).Authorization).toBe('Bearer re_test');
  });

  it('e-poçt rəsmi şablonla gedir: loqo, qurumun adı, növ başlığı, düymə və altlıq', async () => {
    await POST(req({ record: { id: NID } }));
    const sent = JSON.parse(String(calls.find((c) => c.url.includes('resend'))!.init!.body)) as { html: string; text: string };
    expect(sent.html).toContain('https://sosial-is.info/email-logo.png');
    expect(sent.html).toContain('ADPU-nun nəzdində Azərbaycan Dövlət Pedaqoji Kolleci');
    expect(sent.html).toContain('MESAJA CAVAB');
    expect(sent.html).toContain('href="https://sosial-is.info/dashboard/messages"');
    expect(sent.html).toContain('avtomatik göndərilib');
    expect(sent.text).toContain('https://sosial-is.info/dashboard/messages');
  });

  it('form növü üçün yalnız push (e-poçt yoxdur)', async () => {
    notif = { ...notif!, kind: 'form', href: '/f/abc123' };
    const body = await (await POST(req({ record: { id: NID } }))).json();
    expect(body).toMatchObject({ pushed: 1, emailed: false });
  });

  it('istifadəçi seçimləri nəzərə alınır', async () => {
    prefs = [{ push_on: false, email_on: false }];
    const body = await (await POST(req({ record: { id: NID } }))).json();
    expect(body).toMatchObject({ pushed: 0, emailed: false });
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it('ölmüş abunəlik (410) silinir', async () => {
    sendNotification.mockRejectedValue(Object.assign(new Error('gone'), { statusCode: 410 }));
    const body = await (await POST(req({ record: { id: NID } }))).json();
    expect(body.pushed).toBe(0);
    expect(body.retry).toBe(false); // ölmüş abunəlik təkrar cəhd tələb etmir
    expect(calls.some((c) => c.url.includes('push_subscriptions?id=eq.s1') && c.init?.method === 'DELETE')).toBe(true);
  });

  it('e-poçt konfiqurasiya olunmayıbsa təkrar cəhd tələb olunmur', async () => {
    delete process.env.RESEND_API_KEY;
    const body = await (await POST(req({ record: { id: NID } }))).json();
    expect(body).toMatchObject({ emailed: false, retry: false });
  });

  it('təhlükəli href ("//evil") sayt kökünə yönləndirilmir, bildiriş səhifəsinə düşür', async () => {
    notif = { ...notif!, href: '//evil.example' };
    await POST(req({ record: { id: NID } }));
    expect(JSON.parse(sendNotification.mock.calls[0][1] as string).url).toBe('https://sosial-is.info/dashboard/notifications');
  });

  it('GET 405', () => { expect(GET().status).toBe(405); });
});

describe('sb_secret_ açarı', () => {
  it('Authorization başlığı göndərilmir, yalnız apikey', async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_abc123';
    await POST(req({ record: { id: NID } }));
    const h = calls.find((c) => c.url.includes('/rest/v1/notifications?'))!.init!.headers as Record<string, string>;
    expect(h.apikey).toBe('sb_secret_abc123');
    expect(h.Authorization).toBeUndefined();
  });
});

describe('e-poçt: bir neçə Resend hesabı sıra ilə', () => {
  const sends = () => calls.filter((c) => c.url.startsWith('https://api.resend.com/emails'));
  const keyOf = (c: { init?: RequestInit }) => (c.init!.headers as Record<string, string>).Authorization.replace('Bearer ', '');
  const fromOf = (c: { init?: RequestInit }) => (JSON.parse(String(c.init!.body)) as { from: string }).from;
  /** Açar → status/ad cavabı; qalan açarlar uğurludur. */
  const failing = (map: Record<string, { status: number; name?: string } | 'network'>) => {
    const base = fetch as unknown as (url: string, init?: RequestInit) => Promise<Response>;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith('https://api.resend.com/emails')) {
        calls.push({ url, init });
        const r = map[keyOf({ init })];
        if (r === 'network') throw new Error('boom');
        if (r) return new Response(JSON.stringify({ name: r.name ?? 'error' }), { status: r.status });
        return new Response(JSON.stringify({ id: 'e1' }), { status: 200 });
      }
      return base(url, init);
    }));
  };
  const accounts = (...entries: string[]) => { delete process.env.RESEND_API_KEY; process.env.RESEND_ACCOUNTS = entries.join(';'); };

  it('domen verilibsə göndərən ünvan avtomatik qurulur; hesab sırası saxlanır', async () => {
    accounts('re_a1|mail.sosial-is.info', 're_a2|mail1.sosial-is.info');
    const body = await (await POST(req({ record: { id: NID } }))).json();
    expect(body).toMatchObject({ emailed: true, retry: false });
    expect(sends()).toHaveLength(1);
    expect(keyOf(sends()[0])).toBe('re_a1');
    expect(fromOf(sends()[0])).toBe('Sosial İş <noreply@mail.sosial-is.info>');
  });

  it('429 limitdə növbəti hesaba keçir və onun öz domenindən göndərir', async () => {
    accounts('re_b1|mail.sosial-is.info', 're_b2|mail1.sosial-is.info');
    failing({ re_b1: { status: 429, name: 'daily_quota_exceeded' } });
    const body = await (await POST(req({ record: { id: NID } }))).json();
    expect(body).toMatchObject({ emailed: true, retry: false });
    expect(sends().map(keyOf)).toEqual(['re_b1', 're_b2']);
    expect(fromOf(sends()[1])).toBe('Sosial İş <noreply@mail1.sosial-is.info>');
  });

  it('limitə düşən hesab soyumaya düşür: növbəti bildirişdə ilk olaraq yoxlanılmır', async () => {
    accounts('re_c1|mail.sosial-is.info', 're_c2|mail1.sosial-is.info');
    failing({ re_c1: { status: 429, name: 'daily_quota_exceeded' } });
    await POST(req({ record: { id: NID } }));
    notif = { ...notif!, delivered_at: null, processing_until: null };
    calls.length = 0;
    await POST(req({ record: { id: NID } }));
    expect(sends().map(keyOf)).toEqual(['re_c2']);
  });

  it('5xx və şəbəkə xətası da növbəti hesaba keçir; 401 də', async () => {
    accounts('re_d1|mail.sosial-is.info', 're_d2|mail1.sosial-is.info', 're_d3|mail2.sosial-is.info', 're_d4|mail3.sosial-is.info');
    failing({ re_d1: { status: 503 }, re_d2: 'network', re_d3: { status: 401 } });
    const body = await (await POST(req({ record: { id: NID } }))).json();
    expect(body).toMatchObject({ emailed: true });
    expect(sends().map(keyOf)).toEqual(['re_d1', 're_d2', 're_d3', 're_d4']);
  });

  it('bütün hesablar uğursuzdursa retry:true qaytarır', async () => {
    accounts('re_e1|mail.sosial-is.info', 're_e2|mail1.sosial-is.info');
    failing({ re_e1: { status: 429, name: 'rate_limit_exceeded' }, re_e2: { status: 500 } });
    const body = await (await POST(req({ record: { id: NID } }))).json();
    expect(body).toMatchObject({ emailed: false, retry: true });
    expect(sends()).toHaveLength(2);
  });

  it('köhnə RESEND_API_KEY + NOTIFY_EMAIL_FROM siyahının əvvəlində qalır', async () => {
    process.env.RESEND_API_KEY = 're_legacy_f';
    process.env.RESEND_ACCOUNTS = 're_f2|mail1.sosial-is.info';
    failing({ re_legacy_f: { status: 429, name: 'daily_quota_exceeded' } });
    await POST(req({ record: { id: NID } }));
    expect(sends().map(keyOf)).toEqual(['re_legacy_f', 're_f2']);
    expect(fromOf(sends()[0])).toBe('Sosial İş <noreply@sosial-is.info>');
  });

  it('tam "Ad <ünvan>" yazılışı, ad/lokal hissə dəyişənləri və yeni sətirlə ayırma dəstəklənir; səhv qeydlər atlanır', async () => {
    delete process.env.RESEND_API_KEY;
    process.env.NOTIFY_EMAIL_FROM_NAME = 'ADPK Sosial İş'; process.env.NOTIFY_EMAIL_LOCAL = 'bildiris';
    process.env.RESEND_ACCOUNTS = 're_g1|mail.sosial-is.info\nre_g2|Xüsusi <x@mail1.sosial-is.info>\nre_g3|not a domain\n|mail9.sosial-is.info';
    failing({ re_g1: { status: 429, name: 'daily_quota_exceeded' } });
    await POST(req({ record: { id: NID } }));
    expect(sends().map(fromOf)).toEqual(['ADPK Sosial İş <bildiris@mail.sosial-is.info>', 'Xüsusi <x@mail1.sosial-is.info>']);
  });

  it('API açarı Resend-dən başqa yerə və cavaba sızmır', async () => {
    accounts('re_h1|mail.sosial-is.info');
    const res = await POST(req({ record: { id: NID } }));
    expect(JSON.stringify(await res.json())).not.toContain('re_h1');
    expect(calls.filter((c) => !c.url.startsWith('https://api.resend.com/')).some((c) => JSON.stringify(c.init?.headers ?? {}).includes('re_h1'))).toBe(false);
  });
});
