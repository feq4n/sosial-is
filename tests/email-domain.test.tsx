import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { isEmailDomainAllowed, parseAllowedDomains } from '@/lib/emailDomain';

const h = vi.hoisted(() => ({ signUp: vi.fn() }));

vi.mock('@/config/site', async (orig) => ({ ...(await orig<typeof import('@/config/site')>()), ALLOWED_EMAIL_DOMAINS: ['college.az', 'student.college.az'] }));
vi.mock('@/lib/supabase', () => ({
  isConfigured: true,
  supabase: { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signUp: h.signUp } },
  NotConfiguredError: class extends Error {},
}));
vi.mock('@/services/profiles', () => ({ fetchProfile: vi.fn(), updateOwnProfile: vi.fn() }));

import { AuthProvider, useAuth } from '@/context/AuthContext';
import { friendlyError } from '@/utils/errors';

describe('parseAllowedDomains / isEmailDomainAllowed', () => {
  it('boş dəyər məhdudiyyət yaratmır', () => {
    expect(parseAllowedDomains('')).toEqual([]);
    expect(parseAllowedDomains(undefined)).toEqual([]);
    expect(isEmailDomainAllowed('x@istənilən.com', [])).toBe(true);
  });

  it('vergüllə ayrılmış siyahı normallaşır', () => {
    expect(parseAllowedDomains(' College.az , @student.college.az ,, ')).toEqual(['college.az', 'student.college.az']);
  });

  it('yalnız dəqiq domen uyğun gəlir; alt-domen və oxşar domen keçmir', () => {
    const d = ['college.az'];
    expect(isEmailDomainAllowed('a@college.az', d)).toBe(true);
    expect(isEmailDomainAllowed('  A@COLLEGE.AZ ', d)).toBe(true);
    expect(isEmailDomainAllowed('a@mail.college.az', d)).toBe(false);
    expect(isEmailDomainAllowed('a@college.az.evil.com', d)).toBe(false);
    expect(isEmailDomainAllowed('a@evilcollege.az', d)).toBe(false);
    expect(isEmailDomainAllowed('yoxdur', d)).toBe(false);
    expect(isEmailDomainAllowed('a@b@college.az', d)).toBe(true);
  });
});

describe('qeydiyyat domen məhdudiyyəti', () => {
  let ctx: ReturnType<typeof useAuth>;
  function Probe() { ctx = useAuth(); return null; }
  beforeEach(() => { h.signUp.mockReset(); });

  it('icazə verilməyən domen üçün signUp çağırılmır', async () => {
    render(<AuthProvider><Probe /></AuthProvider>);
    const err = await ctx.register({ firstName: 'A', lastName: 'M', email: 'a@gmail.com', password: 'parol1234', specialty: 'Sİ', group: 'Sİ26/01SB' }).catch((e: unknown) => e);
    expect(h.signUp).not.toHaveBeenCalled();
    expect(friendlyError(err)).toBe('Qeydiyyat yalnız icazə verilmiş e-poçt domenləri üçün açıqdır.');
  });

  it('icazə verilən domen keçir', async () => {
    h.signUp.mockResolvedValue({ data: { user: { identities: [{}] }, session: null }, error: null });
    render(<AuthProvider><Probe /></AuthProvider>);
    await ctx.register({ firstName: 'A', lastName: 'M', email: 'a@college.az', password: 'parol1234', specialty: 'Sİ', group: 'Sİ26/01SB' });
    expect(h.signUp).toHaveBeenCalledTimes(1);
  });
});
