import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link2, Save, Undo2 } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { Badge, Button, ErrorBanner, PageHeader } from '@/components/ui';
import { useSeo } from '@/hooks/useSeo';
import { isConfigured } from '@/lib/supabase';
import { changedKeys, configToRows, normalizeConfig, validateDraft, type ConfigKey, type SiteConfig } from '@/lib/siteConfig';
import { createPreviewLink, removeSiteAssetByUrl, restoreConfigVersion, saveSiteConfig, setPreviewConfig, useSavedConfig, type ConfigVersion } from '@/services/siteConfig';
import { formatDateTime } from '@/utils/format';
import { friendlyError } from '@/utils/errors';
import { AdvancedTab } from './appearance/AdvancedTab';
import { AiTab } from './appearance/AiTab';
import { AuthTab } from './appearance/AuthTab';
import { ContentTab } from './appearance/ContentTab';
import { HistoryTab } from './appearance/HistoryTab';
import { NotifyTab } from './appearance/NotifyTab';
import { SeoTab } from './appearance/SeoTab';
import { BrandTab } from './appearance/BrandTab';
import { ColorsTab } from './appearance/ColorsTab';
import { FeaturesTab } from './appearance/FeaturesTab';
import { HomeTab } from './appearance/HomeTab';
import { LookTab } from './appearance/LookTab';
import { NavTab } from './appearance/NavTab';
import { TextsTab } from './appearance/TextsTab';

const TABS = [
  { id: 'colors', label: 'Rənglər' }, { id: 'look', label: 'Şrift və forma' }, { id: 'texts', label: 'Mətnlər' }, { id: 'nav', label: 'Menyu' },
  { id: 'home', label: 'Ana səhifə' }, { id: 'features', label: 'Funksiyalar' }, { id: 'brand', label: 'Brend' },
  { id: 'seo', label: 'SEO' }, { id: 'content', label: 'Kateqoriya və zəng' }, { id: 'auth', label: 'Qeydiyyat' }, { id: 'notify', label: 'Bildirişlər' }, { id: 'ai', label: 'Sosial İş AI' },
  { id: 'advanced', label: 'CSS və ehtiyat' }, { id: 'history', label: 'Tarixçə' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const sig = (c: SiteConfig) => JSON.stringify(configToRows(c));

export default function AdminAppearance() {
  useSeo('Görünüş və tənzimləmələr (admin)', undefined, { noindex: true });
  const toast = useToast();
  const saved = useSavedConfig();
  const [draft, setDraft] = useState<SiteConfig>(saved);
  const touched = useRef(false);
  const [tab, setTab] = useState<TabId>('colors');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [linking, setLinking] = useState(false);

  useEffect(() => { if (!touched.current) setDraft(saved); }, [saved]);

  const update = useCallback((fn: (d: SiteConfig) => SiteConfig) => { touched.current = true; setDraft(fn); }, []);
  const setDraftAll = useCallback((c: SiteConfig) => { touched.current = true; setDraft(c); }, []);

  const dirty = sig(draft) !== sig(saved);
  const errors = useMemo(() => validateDraft(draft), [draft]);
  // Önizləmə: təmizlənmiş qaralama bütün saytda canlı görünür; admin səhifədən çıxanda və ya saxlayanda söndürülür.
  const preview = useMemo(() => normalizeConfig(configToRows(draft)), [draft]);
  useEffect(() => { setPreviewConfig(dirty ? preview : null); }, [dirty, preview]);
  useEffect(() => () => setPreviewConfig(null), []);

  const save = async () => {
    setErr('');
    if (errors.length) { setErr(errors[0]); return; }
    setSaving(true);
    const before = saved.branding;
    try {
      const { historySaved } = await saveSiteConfig(draft, note);
      setNote('');
      touched.current = false;
      const now = normalizeConfig(configToRows(draft)).branding;
      for (const u of [before.logoUrl, before.faviconUrl]) if (u && u !== now.logoUrl && u !== now.faviconUrl) void removeSiteAssetByUrl(u);
      toast.success(historySaved ? 'Tənzimləmələr saxlanıldı və saytda tətbiq olundu' : 'Saxlanıldı, lakin köhnə versiya tarixçəyə yazılmadı (20261129000002 miqrasiyası tətbiq olunubmu?)');
    } catch (e) { setErr(friendlyError(e)); } finally { setSaving(false); }
  };
  const restore = async (v: ConfigVersion, keys?: ConfigKey[]) => {
    touched.current = false;
    const { historySaved } = await restoreConfigVersion(v.id, formatDateTime(v.createdAt), keys);
    toast.success(historySaved ? 'Köhnə versiya bərpa olundu' : 'Bərpa olundu, lakin hazırkı vəziyyət tarixçəyə yazılmadı');
  };
  const makePreviewLink = async () => {
    setErr('');
    if (errors.length) { setErr(errors[0]); return; }
    setLinking(true);
    try {
      const url = await createPreviewLink(draft);
      setPreviewUrl(url);
      try { await navigator.clipboard.writeText(url); toast.success('Önizləmə linki kopyalandı (48 saat qüvvədədir)'); } catch { toast.success('Önizləmə linki hazırdır, aşağıdan kopyalayın'); }
    } catch (e) { setErr(friendlyError(e)); } finally { setLinking(false); }
  };
  const discard = () => { touched.current = false; setDraft(saved); setErr(''); };

  const tabProps = { draft, update };
  return (
    <>
      <PageHeader title="Görünüş və tənzimləmələr" text="Saytın rəngləri, şriftləri, mətnləri, menyusu, ana səhifəsi və funksiyaları buradan idarə olunur. Dəyişikliklər saxlamazdan əvvəl bütün saytda canlı göstərilir." />
      <div className="sticky top-12 z-20 -mx-1 mb-5 grid gap-2 rounded-xl border border-line bg-surface/95 p-3 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            {dirty ? <Badge tone="warn">Saxlanılmamış dəyişikliklər: {changedKeys(saved, preview).length || 1} bölmə</Badge> : <Badge tone="success">Hamısı saxlanılıb</Badge>}
            {!isConfigured && <Badge>Baza qoşulmayıb: yalnız önizləmə</Badge>}
          </div>
          <div className="flex flex-wrap gap-2">
            <input aria-label="Dəyişiklik qeydi (ixtiyari)" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Qeyd (məs. qəbul elanı əlavə olundu)" className="min-h-9 w-56 rounded-lg border border-field-line bg-field px-3 text-sm" />
            <Button variant="secondary" size="sm" onClick={() => void makePreviewLink()} loading={linking} disabled={!dirty || saving || !isConfigured}><Link2 className="size-4" aria-hidden />Önizləmə linki</Button>
            <Button variant="secondary" size="sm" onClick={discard} disabled={!dirty || saving}><Undo2 className="size-4" aria-hidden />Ləğv et</Button>
            <Button size="sm" onClick={() => void save()} loading={saving} disabled={!dirty}><Save className="size-4" aria-hidden />Yadda saxla</Button>
          </div>
        </div>
        {previewUrl && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <input readOnly aria-label="Önizləmə linki" value={previewUrl} onFocus={(e) => e.currentTarget.select()} className="min-h-9 min-w-0 flex-1 rounded-lg border border-field-line bg-field px-3 text-sm" />
            <span className="text-xs text-muted">Linki açan şəxs saxlanmamış dəyişiklikləri görür (48 saat). Sonrakı dəyişikliklər üçün yeni link yaradın.</span>
          </div>
        )}
        {err && <ErrorBanner>{err}</ErrorBanner>}
        {!err && dirty && errors.length > 0 && <p role="alert" className="text-sm font-semibold text-danger">{errors[0]}{errors.length > 1 ? ` (+${errors.length - 1})` : ''}</p>}
      </div>

      <div role="tablist" aria-label="Tənzimləmə bölmələri" className="no-scrollbar mb-6 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} onClick={() => setTab(t.id)}
            className={`-mb-px min-h-11 shrink-0 border-b-2 px-4 text-sm font-semibold transition ${tab === t.id ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink'}`}>{t.label}</button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'colors' && <ColorsTab {...tabProps} />}
        {tab === 'look' && <LookTab {...tabProps} />}
        {tab === 'texts' && <TextsTab {...tabProps} />}
        {tab === 'nav' && <NavTab {...tabProps} />}
        {tab === 'home' && <HomeTab {...tabProps} />}
        {tab === 'features' && <FeaturesTab {...tabProps} />}
        {tab === 'brand' && <BrandTab {...tabProps} />}
        {tab === 'seo' && <SeoTab {...tabProps} />}
        {tab === 'content' && <ContentTab {...tabProps} />}
        {tab === 'auth' && <AuthTab {...tabProps} />}
        {tab === 'notify' && <NotifyTab {...tabProps} />}
        {tab === 'ai' && <AiTab {...tabProps} />}
        {tab === 'advanced' && <AdvancedTab {...tabProps} setDraftAll={setDraftAll} />}
        {tab === 'history' && <HistoryTab dirty={dirty} restore={restore} />}
      </div>
    </>
  );
}
