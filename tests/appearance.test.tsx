import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/context/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({ user: null, profile: null, role: 'admin', loading: false, configured: false, login: vi.fn(), register: vi.fn(), logout: vi.fn() }),
}));

import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/components/Toast';
import AppRoutes from '@/routes/AppRoutes';
import AdminAppearance from '@/pages/admin/Appearance';
import { normalizeConfig } from '@/lib/siteConfig';
import { getSiteConfig, setPreviewConfig } from '@/services/siteConfig';

const wrap = (ui: React.ReactNode, path = '/') => render(<MemoryRouter initialEntries={[path]}><ThemeProvider><ToastProvider>{ui}</ToastProvider></ThemeProvider></MemoryRouter>);

describe('konfiqurasiya sayta təsir edir', () => {
  it('admin mətni, menyu və funksiya bayraqları ictimai saytda görünür', async () => {
    wrap(<AppRoutes />, '/events');
    expect(await screen.findByRole('heading', { level: 1, name: 'Tədbirlər' })).toBeInTheDocument();
    act(() => setPreviewConfig(normalizeConfig({
      texts: { 'page.events.title': 'Fəaliyyətlərimiz' },
      nav: { items: [{ id: 'x', label: 'Yeni keçid', to: '/p/test' }] },
    })));
    expect(await screen.findByRole('heading', { level: 1, name: 'Fəaliyyətlərimiz' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Yeni keçid' }).length).toBeGreaterThan(0);
    expect(within(screen.getByRole('navigation', { name: 'Əsas naviqasiya' })).queryByRole('link', { name: 'Materiallar' })).toBeNull();
    act(() => setPreviewConfig(null));
  });

  it('qeydiyyat bağlıdırsa forma əvəzinə mətn göstərilir', async () => {
    act(() => setPreviewConfig(normalizeConfig({ features: { registration: false } })));
    wrap(<AppRoutes />, '/register');
    expect(await screen.findByText(/qeydiyyatı hazırda bağlıdır/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Şifrə')).toBeNull();
    act(() => setPreviewConfig(null));
  });
});

describe('admin: Görünüş və tənzimləmələr', () => {
  it('rəng dəyişdikdə canlı önizləmə yaranır, ləğv edəndə qaytarılır', async () => {
    const user = userEvent.setup();
    wrap(<AdminAppearance />);
    expect(screen.getByText('Hamısı saxlanılıb')).toBeInTheDocument();
    const hex = screen.getByLabelText('Əsas rəng (düymələr, keçidlər): hex kod');
    await user.clear(hex);
    await user.type(hex, '#112233');
    expect(await screen.findByText(/Saxlanılmamış dəyişikliklər/)).toBeInTheDocument();
    expect(getSiteConfig().theme.light.brand).toBe('#112233');
    await user.click(screen.getByRole('button', { name: /Ləğv et/ }));
    expect(getSiteConfig().theme.light.brand).toBeUndefined();
  });

  it('hazır sxem hər iki temanı dəyişir və səhv menyu keçidi saxlamağı bloklayır', async () => {
    const user = userEvent.setup();
    wrap(<AdminAppearance />);
    await user.click(screen.getByRole('button', { name: /Qırmızı/ }));
    expect(getSiteConfig().theme.light.brand).toBe('#b91c1c');
    expect(getSiteConfig().theme.dark.brand).toBeTruthy();
    await user.click(screen.getByRole('tab', { name: 'Menyu' }));
    const url = screen.getByLabelText('Menyu 1: keçid');
    await user.clear(url);
    await user.type(url, 'javascript:alert(1)');
    expect(screen.getAllByText(/https:\/\/ ilə başlamalıdır/).length).toBeGreaterThan(0);
    expect(getSiteConfig().nav.some((n) => n.to.startsWith('javascript'))).toBe(false);
    await user.click(screen.getByRole('button', { name: /Ləğv et/ }));
  });
});

describe('sosial keçidlər və texniki iş rejimi', () => {
  it('yalnız https sosial keçidlər qalır', () => {
    const c = normalizeConfig({ branding: { social: [{ id: 'a', platform: 'telegram', url: 'https://t.me/x' }, { id: 'b', platform: 'instagram', url: 'http://x' }, { id: 'c', platform: 'zzz', url: 'javascript:1' }] } });
    expect(c.branding.social.map((s) => s.id)).toEqual(['a']);
  });
  it('footer-də göstərilir', async () => {
    act(() => setPreviewConfig(normalizeConfig({ branding: { social: [{ id: 'a', platform: 'telegram', url: 'https://t.me/x' }] } })));
    wrap(<AppRoutes />, '/contact');
    expect((await screen.findAllByRole('link', { name: 'Telegram' }))[0]).toHaveAttribute('href', 'https://t.me/x');
    act(() => setPreviewConfig(null));
  });
  it('texniki işdə ziyarətçi növbə səhifəsini görür, giriş açıq qalır', async () => {
    act(() => setPreviewConfig(normalizeConfig({ features: { maintenance: { enabled: true, title: 'Təmir gedir', message: 'Gözləyin' } } })));
    const r = wrap(<AppRoutes />, '/events');
    expect(await screen.findByRole('heading', { level: 1, name: 'Təmir gedir' })).toBeInTheDocument();
    r.unmount();
    wrap(<AppRoutes />, '/login');
    expect(await screen.findByRole('heading', { level: 1, name: 'Daxil ol' })).toBeInTheDocument();
    act(() => setPreviewConfig(null));
  });
});
