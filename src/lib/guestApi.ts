import { NotConfiguredError } from '@/lib/supabase';

const ENDPOINT = '/api/guest-message';

export async function postGuestMessage(payload: Record<string, unknown>): Promise<void> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (res.ok) return;
  const code = await res
    .json()
    .then((data: { error?: { code?: unknown } }) => (typeof data?.error?.code === 'string' ? data.error.code : ''))
    .catch(() => '');
  if (code === 'captcha_failed') throw Object.assign(new Error('captcha-failed'), { code: 'captcha_failed' });
  if (code === 'rate_limited') throw Object.assign(new Error('message-rate-limit'), { code: '54000' });
  if (code === 'invalid_request') throw Object.assign(new Error('invalid-message'), { code: 'validation_failed' });
  if (code === 'not_configured') throw new NotConfiguredError();
  throw Object.assign(new Error('guest-message-failed'), { code: String(res.status) });
}
