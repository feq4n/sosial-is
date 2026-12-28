import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../api/chat';

const GUEST = '11111111-1111-4111-8111-111111111111';
let sent = '';
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const call = (body: unknown, ip: string) => POST(new Request('https://x.az/api/chat', { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': ip }, body: JSON.stringify(body) }));

beforeEach(() => {
  vi.stubEnv('SUPABASE_URL', 'https://db.test');
  vi.stubEnv('SUPABASE_ANON_KEY', 'anon');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
  vi.stubEnv('GROQ_API_KEY', 'k');
  vi.stubEnv('CHAT_PUBLIC', '');
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('guest_quizzes')) return String(init?.body).includes(GUEST) ? reply([{ questions: [{ id: 'q1', q: 'Sual?', o: ['OLT', 'ONT'], c: 0 }, { id: 'q2', q: 'Açıq sual?', o: ['Nümunə mətn'], c: 0 }] }]) : reply({}, 400);
    if (url.includes('groq')) { sent = String(init?.body); return reply({ choices: [{ message: { content: 'izah' } }] }); }
    return reply([]);
  }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('test sualının AI izahı', () => {
  it('etibarlı qonaq linki ilə işləyir, sualı bazadan götürür', async () => {
    const res = await call({ quiz: { kind: 'explain', id: 'q1', guest: GUEST }, messages: [{ role: 'user', content: 'sirli' }] }, '10.0.0.1');
    expect(res.status).toBe(200);
    expect(sent).toContain('Düzgün cavab: OLT');
    expect(sent).not.toContain('sirli');
  });

  it('açıq cavabı yoxlamaq üçün nümunə və tələbə cavabını göndərir, boş cavabı rədd edir', async () => {
    expect((await call({ quiz: { kind: 'grade', id: 'q1', answer: 'mənim cavabım', guest: GUEST } }, '10.0.0.5')).status).toBe(200);
    expect(sent).toContain('mənim cavabım');
    expect(sent).toContain('BAL: X/10');
    expect((await call({ quiz: { kind: 'grade', id: 'q1', guest: GUEST } }, '10.0.0.5')).status).toBe(400);
  });

  it('açıq sualın izahında variantlardan söz açılmır', async () => {
    expect((await call({ quiz: { kind: 'explain', id: 'q2', guest: GUEST } }, '10.0.0.6')).status).toBe(200);
    expect(sent).toContain('Nümunə cavab: Nümunə mətn');
    expect(sent).not.toContain('Variantlar:');
  });

  it('yanlış link, naməlum sual və ümumi söhbət rədd edilir', async () => {
    expect((await call({ quiz: { kind: 'explain', id: 'q1', guest: '22222222-2222-4222-8222-222222222222' } }, '10.0.0.2')).status).toBe(400);
    expect((await call({ quiz: { kind: 'explain', id: 'yox', guest: GUEST } }, '10.0.0.2')).status).toBe(400);
    expect((await call({ quiz: { kind: 'explain', id: 'q1' } }, '10.0.0.3')).status).toBe(403);
    expect((await call({ messages: [{ role: 'user', content: 'salam' }] }, '10.0.0.4')).status).toBe(403);
  });
});
