import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@/lib/supabase', () => ({ isConfigured: true, supabase: {}, NotConfiguredError: class extends Error {} }));
vi.mock('@/services/siteConfig', async (orig) => ({ ...(await orig<typeof import('@/services/siteConfig')>()), fetchPreviewConfig: vi.fn() }));

import { PreviewBar } from '@/components/PreviewBar';
import { normalizeConfig } from '@/lib/siteConfig';
import { fetchPreviewConfig, getSiteConfig, setPreviewConfig } from '@/services/siteConfig';

const ID = '8f14e45f-ceea-467f-a0e6-1f6b0a9a3c11';

beforeEach(() => { sessionStorage.clear(); window.history.replaceState(null, '', '/'); });
afterEach(() => { act(() => setPreviewConfig(null)); document.head.querySelectorAll('meta[name="robots"]').forEach((m) => m.remove()); });

describe('PreviewBar', () => {
  it('?preview=<id> qaralamanı tətbiq edir, linkdən parametri silir, noindex qoyur', async () => {
    vi.mocked(fetchPreviewConfig).mockResolvedValue(normalizeConfig({ texts: { 'home.hero.login': 'Önizləmə girişi' } }));
    window.history.replaceState(null, '', `/events?preview=${ID}&x=1`);
    render(<PreviewBar />);
    expect(await screen.findByText(/hələ saytda dərc olunmayıb/)).toBeInTheDocument();
    expect(fetchPreviewConfig).toHaveBeenCalledWith(ID);
    expect(getSiteConfig().texts['home.hero.login']).toBe('Önizləmə girişi');
    expect(window.location.search).toBe('?x=1');
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  });

  it('“Bağla” önizləməni söndürür və sessiyadan silir', async () => {
    vi.mocked(fetchPreviewConfig).mockResolvedValue(normalizeConfig({ texts: { 'home.hero.login': 'Önizləmə girişi' } }));
    window.history.replaceState(null, '', `/?preview=${ID}`);
    render(<PreviewBar />);
    await userEvent.click(await screen.findByRole('button', { name: 'Önizləməni bağla' }));
    expect(screen.queryByRole('status')).toBeNull();
    expect(getSiteConfig().texts['home.hero.login']).toBeUndefined();
    expect(sessionStorage.getItem('sosial-is-preview')).toBeNull();
  });

  it('vaxtı bitmiş/yanlış link: sayt adi qalır, zolaq göstərilmir', async () => {
    vi.mocked(fetchPreviewConfig).mockResolvedValue(null);
    window.history.replaceState(null, '', `/?preview=${ID}`);
    render(<PreviewBar />);
    await vi.waitFor(() => expect(fetchPreviewConfig).toHaveBeenCalled());
    expect(screen.queryByRole('status')).toBeNull();
    expect(sessionStorage.getItem('sosial-is-preview')).toBeNull();
  });

  it('parametr yoxdursa heç nə çağırılmır; sessiyadakı id səhifələr arası saxlanır', async () => {
    vi.mocked(fetchPreviewConfig).mockClear();
    render(<PreviewBar />);
    expect(fetchPreviewConfig).not.toHaveBeenCalled();
    sessionStorage.setItem('sosial-is-preview', ID);
    vi.mocked(fetchPreviewConfig).mockResolvedValue(normalizeConfig({}));
    render(<PreviewBar />);
    expect(await screen.findByText(/hələ saytda dərc olunmayıb/)).toBeInTheDocument();
  });
});
