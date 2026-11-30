import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/context/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({ user: null, profile: null, role: 'admin', loading: false, configured: false, login: vi.fn(), register: vi.fn(), logout: vi.fn() }),
}));

import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/components/Toast';
import { SiteBanner } from '@/components/SiteBanner';
import AdminAppearance from '@/pages/admin/Appearance';
import { BANNER_QUEUE_MAX, liveBanner, normalizeConfig, validateDraft, type FeaturesConfig } from '@/lib/siteConfig';
import { getSiteConfig, setPreviewConfig } from '@/services/siteConfig';

const wrap = (ui: React.ReactNode) => render(<MemoryRouter><ThemeProvider><ToastProvider>{ui}</ToastProvider></ThemeProvider></MemoryRouter>);
const q = (p: object) => ({ id: 'x', enabled: true, text: 'Zolaq', url: '', tone: 'brand', startsAt: '', endsAt: '', ...p });
const feats = (banner: object, queue: object[]) => normalizeConfig({ features: { banner: { enabled: true, text: 'Əsas', ...banner }, bannerQueue: queue } }).features;

afterEach(() => { vi.useRealTimers(); act(() => setPreviewConfig(null)); });

describe('zolaq növbəsi: məntiq', () => {
  const t = (s: string) => Date.parse(s);

  it('əsas zolaq görünürsə o, yoxsa vaxtı çatmış ilk növbə zolağı', () => {
    const f = feats({ enabled: false }, [
      q({ id: 'a', text: 'Qəbul', startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-10T00:00:00Z' }),
      q({ id: 'b', text: 'İmtahan', startsAt: '2026-12-05T00:00:00Z', endsAt: '2026-12-20T00:00:00Z' }),
    ]);
    expect(liveBanner(f, t('2026-11-30T00:00:00Z'))).toBeNull();
    expect(liveBanner(f, t('2026-12-02T00:00:00Z'))?.text).toBe('Qəbul');
    expect(liveBanner(f, t('2026-12-07T00:00:00Z'))?.text).toBe('Qəbul'); // sıra: ilk vaxtı çatmış
    expect(liveBanner(f, t('2026-12-12T00:00:00Z'))?.text).toBe('İmtahan');
    expect(liveBanner(f, t('2026-12-25T00:00:00Z'))).toBeNull();
    const withMain = feats({}, [q({ text: 'Növbə' })]);
    expect(liveBanner(withMain)?.text).toBe('Əsas');
  });

  it('normallaşdırma: limit, təkrar id, naməlum rəng və təhlükəli keçid', () => {
    const many = Array.from({ length: BANNER_QUEUE_MAX + 5 }, () => q({ id: 'dup' }));
    const f = normalizeConfig({ features: { bannerQueue: [...many, 'xxx', null] } }).features;
    expect(f.bannerQueue).toHaveLength(BANNER_QUEUE_MAX);
    expect(new Set(f.bannerQueue.map((x) => x.id)).size).toBe(BANNER_QUEUE_MAX);
    const g = normalizeConfig({ features: { bannerQueue: [q({ tone: 'pink', url: 'javascript:alert(1)', startsAt: 'xyz' })] } }).features.bannerQueue[0];
    expect(g.tone).toBe('brand');
    expect(g.url).toBe('');
    expect(g.startsAt).toBe('');
  });

  it('köhnə konfiqurasiya (növbəsiz) boş növbə verir', () => {
    expect(normalizeConfig({ features: { banner: { enabled: true, text: 'x' } } }).features.bannerQueue).toEqual([]);
  });

  it('saxlamadan əvvəl yoxlama: mətnsiz aktiv, səhv keçid, tərs tarixlər', () => {
    const base = normalizeConfig({});
    const bad = { ...base, features: { ...base.features, bannerQueue: [
      q({ id: 'a', text: '' }), q({ id: 'b', url: '/ok' }), { ...q({ id: 'c' }), url: 'ftp://x' }, q({ id: 'd', startsAt: '2026-12-05T00:00:00.000Z', endsAt: '2026-12-01T00:00:00.000Z' }),
    ] as FeaturesConfig['bannerQueue'] } };
    const errs = validateDraft(bad);
    expect(errs.some((e) => e.includes('1-ci zolaq') && e.includes('mətni boşdur'))).toBe(true);
    expect(errs.some((e) => e.includes('3-ci zolaq') && e.includes('keçid'))).toBe(true);
    expect(errs.some((e) => e.includes('4-ci zolaq') && e.includes('bitmə'))).toBe(true);
    expect(errs.some((e) => e.includes('2-ci zolaq'))).toBe(false);
  });
});

describe('SiteBanner: növbə vaxtı çatanda özü dəyişir', () => {
  it('başlama anında zolaq görünür, bitəndə itir (səhifəni yeniləmədən)', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
    act(() => setPreviewConfig(normalizeConfig({ features: { bannerQueue: [q({ text: 'Qəbul başlayır', startsAt: '2026-12-01T10:00:05.000Z', endsAt: '2026-12-01T10:00:15.000Z' })] } })));
    wrap(<SiteBanner />);
    expect(screen.queryByText('Qəbul başlayır')).toBeNull();
    act(() => { vi.advanceTimersByTime(6_000); });
    expect(screen.getByText('Qəbul başlayır')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(screen.queryByText('Qəbul başlayır')).toBeNull();
  });
});

describe('admin: Funksiyalar → zolaq növbəsi', () => {
  it('zolaq əlavə olunur, mətn yazılır, sırası dəyişir və silinir', async () => {
    const user = userEvent.setup();
    wrap(<AdminAppearance />);
    await user.click(screen.getByRole('tab', { name: 'Funksiyalar' }));
    expect(screen.getByText('Hələ planlanmış zolaq yoxdur.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Zolaq əlavə et/ }));
    await user.click(screen.getByRole('button', { name: /Zolaq əlavə et/ }));
    await user.type(screen.getByLabelText('Zolaq 1: mətn'), 'Qəbul');
    await user.type(screen.getByLabelText('Zolaq 2: mətn'), 'İmtahan');
    expect(getSiteConfig().features.bannerQueue.map((x) => x.text)).toEqual(['Qəbul', 'İmtahan']);
    await user.click(screen.getByRole('button', { name: 'Zolaq 2: yuxarı' }));
    expect(getSiteConfig().features.bannerQueue.map((x) => x.text)).toEqual(['İmtahan', 'Qəbul']);
    await user.click(screen.getByRole('button', { name: 'Zolaq 1: sil' }));
    expect(getSiteConfig().features.bannerQueue.map((x) => x.text)).toEqual(['Qəbul']);
    await user.click(screen.getByRole('button', { name: /Ləğv et/ }));
    expect(getSiteConfig().features.bannerQueue).toEqual([]);
  });
});
