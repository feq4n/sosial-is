import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../api/chat';

const reply = (body: unknown) => new Response(JSON.stringify(body));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('model avtomatik seçilir', () => {
  it('provayderin model siyahısından söhbət modelini götürür', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://db.test');
    vi.stubEnv('SUPABASE_ANON_KEY', 'anon');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'srv');
    vi.stubEnv('GROQ_API_KEY', '');
    vi.stubEnv('CHAT_PUBLIC', 'true');
    let used = '';
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('ai_providers')) return reply([{ id: 'p', base_url: 'https://ai.test/v1/chat/completions', model: 'auto', api_key: 'key' }]);
      if (url === 'https://ai.test/v1/models') return reply({ data: [{ id: 'whisper-large' }, { id: 'small-x' }, { id: 'llama-3.3-70b-versatile' }] });
      if (url.includes('ai.test')) { used = (JSON.parse(String(init?.body)) as { model: string }).model; return reply({ choices: [{ message: { content: 'salam' } }] }); }
      return reply([]);
    }));
    const res = await POST(new Request('https://x.az/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'salam' }] }) }));
    expect(res.status).toBe(200);
    expect(used).toBe('llama-3.3-70b-versatile');
  });
});
