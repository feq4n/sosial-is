import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../api/chat';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('AI marşrutlaşdırıcı', () => {
  it('birinci API limitdədirsə ikinciyə keçir', async () => {
    vi.stubEnv('CHAT_PUBLIC', 'true');
    vi.stubEnv('GROQ_API_KEY', '');
    vi.stubEnv('SUPABASE_URL', 'https://db.test');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service');
    const used: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('ai_providers')) return Response.json(['a', 'b'].map((id) => ({ id, base_url: `https://${id}.test`, model: 'm', api_key: 'k' })));
      if (url === 'https://a.test') { used.push('a'); return new Response('', { status: 429 }); }
      if (url === 'https://b.test') { used.push('b'); return Response.json({ choices: [{ message: { content: 'cavab' } }] }); }
      return Response.json([]);
    }));
    const res = await POST(new Request('https://sosial-is.info/api/chat', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://sosial-is.info' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'salam' }] }) }));
    expect((await res.json()).reply).toBe('cavab');
    expect(used).toEqual(['a', 'b']);
  });
});
