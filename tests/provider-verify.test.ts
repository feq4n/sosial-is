import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../api/chat';

const ID = '11111111-1111-4111-8111-111111111111';
let writes: string[] = [];
let owner = true;
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const save = (key: string) => POST(new Request('https://x.az/api/chat', {
  method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${'t'.repeat(30)}` },
  body: JSON.stringify({ save: { id: null, name: 'N', url: 'https://ai.test/v1/chat/completions', key, priority: 1, enabled: true, task: 'all' } }),
}));

beforeEach(() => {
  writes = []; owner = true;
  vi.stubEnv('SUPABASE_URL', 'https://db.test');
  vi.stubEnv('SUPABASE_ANON_KEY', 'anon');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'srv');
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/auth/v1/user')) return reply({ id: ID });
    if (url.includes('profiles?')) return reply([{ role: 'admin', is_super_admin: owner }]);
    if (url.endsWith('/rest/v1/ai_providers')) { writes.push(String(init?.body)); return reply({}, 201); }
    if (url === 'https://ai.test/v1/models') return reply({ data: [{ id: 'llama-3.3-70b' }] });
    if (url.includes('ai.test')) return String(new Headers(init?.headers).get('authorization')).includes('good-key') ? reply({ choices: [{ message: { content: 'ok' } }] }) : reply({}, 401);
    return reply([]);
  }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('API yalnız yoxlandıqdan sonra əlavə olunur', () => {
  it('səhv açarı yazmır', async () => {
    const res = await save('bad-key-123');
    expect(res.status).toBe(422);
    expect(writes).toHaveLength(0);
  });
  it('işləyən açarı yazır', async () => {
    expect((await save('good-key-123')).status).toBe(200);
    expect(writes).toHaveLength(1);
  });
  it('super admin olmayan əlavə edə bilmir', async () => {
    owner = false;
    expect((await save('good-key-123')).status).toBe(403);
    expect(writes).toHaveLength(0);
  });
});
