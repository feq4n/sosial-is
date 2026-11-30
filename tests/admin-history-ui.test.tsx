import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/lib/supabase', () => ({ isConfigured: true, supabase: {}, NotConfiguredError: class extends Error {} }));
vi.mock('@/services/siteConfig', async (orig) => ({
  ...(await orig<typeof import('@/services/siteConfig')>()),
  listConfigHistory: vi.fn(), diffRestore: vi.fn(), diffForVersion: vi.fn(), diffVersions: vi.fn(), listAuditLog: vi.fn(),
}));

import { HistoryTab } from '@/pages/admin/appearance/HistoryTab';
import { AdminActivity } from '@/pages/admin/Activity';
import { diffForVersion, diffRestore, diffVersions, listAuditLog, listConfigHistory, type ConfigVersion } from '@/services/siteConfig';
import type { DiffItem } from '@/lib/configDiff';

const V = (id: string, author: string, keys: ConfigVersion['changedKeys'], note = ''): ConfigVersion => ({ id, createdAt: '2026-11-29T10:05:00.000Z', note, changedKeys: keys, createdBy: 'u', author });
const versions = [V('v2', 'Fəqan Gəraylı', ['theme', 'features']), V('v1', 'Aysun Əliyeva', ['texts'], 'Mətn düzəlişi')];

const colorDiff: DiffItem = { key: 'theme', label: 'Rəng (açıq rejim): Əsas rəng', from: '#087a50', to: '#1d4ed8' };
const bannerDiff: DiffItem = { key: 'features', label: 'Elan zolağı', from: 'aktiv', to: 'söndürülüb' };

beforeEach(() => {
  vi.mocked(listConfigHistory).mockResolvedValue(versions);
  vi.mocked(diffRestore).mockResolvedValue([colorDiff, bannerDiff]);
  vi.mocked(diffForVersion).mockResolvedValue([colorDiff]);
  vi.mocked(diffVersions).mockResolvedValue([bannerDiff]);
  vi.mocked(listAuditLog).mockResolvedValue([
    { id: '2', createdAt: '2026-11-30T09:00:00.000Z', action: 'delete', entity: 'Elan', summary: 'Köhnə elan', author: 'Fəqan Gəraylı' },
    { id: '1', createdAt: '2026-11-30T08:00:00.000Z', action: 'role', entity: 'İstifadəçi', summary: 'a@b.az: student → editor', author: 'Aysun Əliyeva' },
  ]);
});

describe('HistoryTab: müəllif, fərq, seçmə bərpa', () => {
  it('müəllif görünür və “Nələr dəyişib” fərqi rəng kvadratı ilə göstərir', async () => {
    const user = userEvent.setup();
    render(<HistoryTab dirty={false} restore={vi.fn()} />);
    expect(await screen.findByText('Fəqan Gəraylı')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Nələr dəyişib' })[0]);
    expect(await screen.findByText('Rəng (açıq rejim): Əsas rəng')).toBeInTheDocument();
    expect(screen.getByText('#1d4ed8')).toBeInTheDocument();
    // ən son versiya üçün növbəti = null, köhnə üçün növbəti = ən son
    expect(diffForVersion).toHaveBeenCalledWith('v2', null);
  });

  it('hamısı seçiləndə tam bərpa (keys verilmir)', async () => {
    const user = userEvent.setup();
    const restore = vi.fn().mockResolvedValue(undefined);
    render(<HistoryTab dirty={false} restore={restore} />);
    await user.click((await screen.findAllByRole('button', { name: /versiyaya qayıt/ }))[0]);
    const dlg = await screen.findByRole('dialog');
    expect(await within(dlg).findByText('Elan zolağı')).toBeInTheDocument();
    await user.click(within(dlg).getByRole('button', { name: 'Qayıt' }));
    expect(restore).toHaveBeenCalledWith(versions[0], undefined);
  });

  it('bölməni götürəndə yalnız seçilənlər qaytarılır; heç nə seçilməyəndə düymə söndürülür', async () => {
    const user = userEvent.setup();
    const restore = vi.fn().mockResolvedValue(undefined);
    render(<HistoryTab dirty={false} restore={restore} />);
    await user.click((await screen.findAllByRole('button', { name: /versiyaya qayıt/ }))[0]);
    const dlg = await screen.findByRole('dialog');
    await user.click(await within(dlg).findByRole('checkbox', { name: /Funksiyalar/ }));
    await user.click(within(dlg).getByRole('button', { name: 'Seçilənləri qaytar' }));
    expect(restore).toHaveBeenCalledWith(versions[0], ['theme']);
  });

  it('bütün bölmələr götürülsə təsdiq düyməsi söndürülür', async () => {
    const user = userEvent.setup();
    render(<HistoryTab dirty={false} restore={vi.fn()} />);
    await user.click((await screen.findAllByRole('button', { name: /versiyaya qayıt/ }))[0]);
    const dlg = await screen.findByRole('dialog');
    await user.click(await within(dlg).findByRole('checkbox', { name: /Rənglər/ }));
    await user.click(within(dlg).getByRole('checkbox', { name: /Funksiyalar/ }));
    expect(within(dlg).getByRole('button', { name: /Qayıt|Seçilənləri qaytar/ })).toBeDisabled();
  });
});

describe('Hərəkət jurnalı səhifəsi', () => {
  const wrap = () => render(<MemoryRouter><AdminActivity /></MemoryRouter>);

  it('tənzimləmələr: müəllif, qeyd və bölmə nişanları; müqayisə iki vəziyyət arasında fərq göstərir', async () => {
    const user = userEvent.setup();
    wrap();
    expect(await screen.findByText('Aysun Əliyeva')).toBeInTheDocument();
    expect(screen.getByText('Mətn düzəlişi')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Əvvəl'), 'v1');
    expect(await screen.findByText('Elan zolağı')).toBeInTheDocument();
    expect(diffVersions).toHaveBeenCalledWith('v1', 'current');
  });

  it('məzmun əməliyyatları: hərəkət nişanı, müəllif və növ filtri', async () => {
    const user = userEvent.setup();
    wrap();
    await user.click(await screen.findByRole('tab', { name: 'Məzmun əməliyyatları' }));
    expect(await screen.findByText('Silindi')).toBeInTheDocument();
    expect(screen.getByText('Rol dəyişdi')).toBeInTheDocument();
    expect(screen.getByText('a@b.az: student → editor')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Növ'), 'Elan');
    expect(screen.queryByText('Rol dəyişdi')).toBeNull();
    expect(screen.getByText('Köhnə elan')).toBeInTheDocument();
  });

  it('boş jurnal üçün izah göstərilir', async () => {
    vi.mocked(listAuditLog).mockResolvedValue([]);
    const user = userEvent.setup();
    wrap();
    await user.click(await screen.findByRole('tab', { name: 'Məzmun əməliyyatları' }));
    expect(await screen.findByText('Jurnal boşdur')).toBeInTheDocument();
  });
});
