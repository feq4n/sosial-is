import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { Role } from '@/types';

const h = vi.hoisted(() => ({
  auth: { user: { uid: 'u1', email: 'a@b.az' } as unknown, role: 'admin' as Role },
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ ...h.auth, profile: null, loading: false }),
}));

import { GuideCard } from '@/components/admin/GuideCard';
import AdminGuide from '@/pages/admin/Guide';
import { GUIDE_STEPS, computeProgress, guideSteps, parseRead } from '@/lib/adminGuide';

const wrap = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

beforeEach(() => {
  localStorage.clear();
  window.dispatchEvent(new StorageEvent('storage', { key: null }));
  h.auth.user = { uid: 'u1', email: 'a@b.az' };
  h.auth.role = 'admin';
});

describe('bələdçi məntiqi', () => {
  it('redaktor yalnız öz bölmələrini görür, admin hamısını', () => {
    const editor = guideSteps('editor');
    expect(editor.length).toBeGreaterThan(0);
    expect(editor.every((s) => !s.adminOnly)).toBe(true);
    expect(guideSteps('admin')).toHaveLength(GUIDE_STEPS.length);
    expect(guideSteps('admin').length).toBeGreaterThan(editor.length);
  });

  it('addımların id-ləri unikaldır', () => {
    expect(new Set(GUIDE_STEPS.map((s) => s.id)).size).toBe(GUIDE_STEPS.length);
  });

  it('irəliləyiş faizi yalnız cari addımları sayır', () => {
    const steps = guideSteps('admin');
    expect(computeProgress(steps, new Set())).toMatchObject({ done: 0, percent: 0, complete: false });
    expect(computeProgress(steps, new Set(['köhnə-addım']))).toMatchObject({ done: 0, complete: false });
    const all = computeProgress(steps, new Set(steps.map((s) => s.id)));
    expect(all).toMatchObject({ percent: 100, complete: true });
  });

  it('pozulmuş saxlanılmış dəyər boş siyahı kimi oxunur', () => {
    expect(parseRead('{pozuq').size).toBe(0);
    expect(parseRead('{"a":1}').size).toBe(0);
    expect([...parseRead('["a",1,"b"]')]).toEqual(['a', 'b']);
  });
});

describe('ana ekrandakı bələdçi kartı', () => {
  it('oxunmamış olduqda görünür və irəliləyişi göstərir', () => {
    wrap(<GuideCard />);
    expect(screen.getByRole('link', { name: /Oxumağa başla/ })).toHaveAttribute('href', '/admin/guide');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('100% olduqda ana ekrandan yox olur', () => {
    localStorage.setItem('sosial-is:admin-guide:u1', JSON.stringify(guideSteps('admin').map((s) => s.id)));
    wrap(<GuideCard />);
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByRole('link', { name: /Oxumağa/ })).toBeNull();
  });

  it('hər istifadəçinin irəliləyişi ayrıdır', () => {
    localStorage.setItem('sosial-is:admin-guide:u1', JSON.stringify(guideSteps('admin').map((s) => s.id)));
    h.auth.user = { uid: 'u2', email: 'c@d.az' };
    wrap(<GuideCard />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });
});

describe('bələdçi səhifəsi', () => {
  it('“Oxudum” irəliləyişi artırır və növbəti oxunmamış bölməni açır', async () => {
    const user = userEvent.setup();
    wrap(<AdminGuide />);
    const steps = guideSteps('admin');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    await user.click(screen.getByRole('button', { name: 'Oxudum' }));
    expect(JSON.parse(localStorage.getItem('sosial-is:admin-guide:u1') as string)).toEqual([steps[0].id]);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(Math.floor(100 / steps.length)));
    expect(screen.getByRole('button', { name: new RegExp(steps[1].title) })).toHaveAttribute('aria-expanded', 'true');
  });

  it('bütün bölmələr oxunduqda 100% göstərilir, menyu üçün səhifə isə açıq qalır', async () => {
    const user = userEvent.setup();
    wrap(<AdminGuide />);
    const total = guideSteps('admin').length;
    for (let i = 0; i < total; i++) await user.click(await screen.findByRole('button', { name: 'Oxudum' }));
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByRole('status')).toHaveTextContent(/Hamısı oxunub/);
    expect(screen.getByRole('heading', { level: 1, name: 'Admin bələdçisi' })).toBeInTheDocument();
  });

  it('kart başqa komponentdə eyni anda yenilənir', async () => {
    const user = userEvent.setup();
    wrap(<><GuideCard /><AdminGuide /></>);
    expect(screen.getAllByRole('progressbar')).toHaveLength(2);
    const total = guideSteps('admin').length;
    for (let i = 0; i < total; i++) await user.click(await screen.findByRole('button', { name: 'Oxudum' }));
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(screen.queryByRole('link', { name: /Oxumağa/ })).toBeNull();
  });

  it('“Yenidən başla” irəliləyişi sıfırlayır və kart geri qayıdır', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const user = userEvent.setup();
    wrap(<><GuideCard /><AdminGuide /></>);
    await user.click(await screen.findByRole('button', { name: 'Oxudum' }));
    await user.click(screen.getByRole('button', { name: /Yenidən başla/ }));
    expect(localStorage.getItem('sosial-is:admin-guide:u1')).toBeNull();
    expect(screen.getAllByRole('progressbar')[0]).toHaveAttribute('aria-valuenow', '0');
  });

  it('başqa tabda dəyişiklik storage hadisəsi ilə görünür', () => {
    wrap(<GuideCard />);
    act(() => {
      localStorage.setItem('sosial-is:admin-guide:u1', JSON.stringify(guideSteps('admin').map((s) => s.id)));
      window.dispatchEvent(new StorageEvent('storage', { key: 'sosial-is:admin-guide:u1' }));
    });
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});
