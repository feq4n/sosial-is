import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { isConfigured, supabase } from '@/lib/supabase';
import { ADPK_DEFAULT_NAME, CONFIG_KEYS, DEFAULT_CONFIG, changedKeys, configToRows, normalizeConfig, type ConfigKey, type SiteConfig } from '@/lib/siteConfig';
import { BOOT_KEY, bootPayload } from '@/lib/themeCss';
import { fillVars, TEXT_DEFAULTS } from '@/config/texts';
import { need, unwrap } from './db';
import { removeStoredFile, uploadFile } from './files';
import { checkPhotoFile } from '@/utils/upload';

/**
 * Sayt tənzimləmələrinin paylaşılan yaddaşı: bir dəfə yüklənir, admin saxlayanda yenilənir.
 * `setPreviewConfig` admin panelində qaralamanı saxlamadan bütün saytda canlı göstərir (saxlanılmış dəyər toxunulmaz qalır).
 */
let saved: SiteConfig = DEFAULT_CONFIG;
let preview: SiteConfig | null = null;
let loaded = false;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const getSiteConfig = (): SiteConfig => preview ?? saved;
export const getSavedConfig = (): SiteConfig => saved;

export function setPreviewConfig(c: SiteConfig | null) { preview = c; emit(); }

function writeBootCache(c: SiteConfig) {
  try { localStorage.setItem(BOOT_KEY, JSON.stringify(bootPayload(c))); } catch { /* məxfi rejim */ }
}

export function loadSiteConfig(force = false): Promise<void> {
  if (!force && (loaded || inflight)) return inflight ?? Promise.resolve();
  inflight = (async () => {
    if (!isConfigured) return;
    const rows = unwrap(await supabase.from('site_config').select('key, value')) as { key: string; value: unknown }[];
    const raw: Partial<Record<ConfigKey, unknown>> = {};
    for (const r of rows) if ((CONFIG_KEYS as string[]).includes(r.key)) raw[r.key as ConfigKey] = r.value;
    saved = normalizeConfig(raw);
    loaded = true;
    writeBootCache(saved);
    emit();
  })().catch(() => { /* cədvəl yoxdur / şəbəkə xətası: standartla davam */ }).finally(() => { inflight = null; });
  return inflight;
}

/** Yalnız dəyişən açarları yazır (əvvəl yenilə, sətir yoxdursa əlavə et: `key` sütununa UPDATE icazəsi yoxdur). */
export async function saveSiteConfig(next: SiteConfig): Promise<void> {
  need();
  const clean = normalizeConfig(configToRows(next));
  const keys = changedKeys(saved, clean);
  const rows = configToRows(clean);
  for (const key of keys) {
    const value = rows[key];
    const updated = unwrap(await supabase.from('site_config').update({ value }).eq('key', key).select('key')) as unknown[] | null;
    if (!updated?.length) unwrap(await supabase.from('site_config').insert({ key, value }));
  }
  saved = clean;
  loaded = true;
  preview = null;
  writeBootCache(saved);
  emit();
}

/** Loqo/favicon üçün şəkil yükləyir; qaytarılan ictimai https ünvanı konfiqurasiyaya yazılır. */
export async function uploadSiteAsset(file: File): Promise<{ url: string; path: string }> {
  need();
  const c = await checkPhotoFile(file);
  const path = await uploadFile('site-assets', file, c.ext);
  const { data } = supabase.storage.from('site-assets').getPublicUrl(path);
  if (!data?.publicUrl) { await removeStoredFile('site-assets', path); throw new Error('upload-url-missing'); }
  return { url: data.publicUrl, path };
}

/** Köhnə şəkli təmizləyir (ünvandan yol çıxarılır; yad ünvan və xəta səssiz keçilir). */
export async function removeSiteAssetByUrl(url: string) {
  const m = /\/site-assets\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/.exec(url);
  if (m) await removeStoredFile('site-assets', m[1]);
}

/* ------------------------------ Hook-lar ------------------------------ */

/** Yalnız bazada SAXLANILMIŞ konfiqurasiya (admin qaralaması/önizləmə nəzərə alınmır). */
export function useSavedConfig(): SiteConfig {
  const v = useSyncExternalStore(subscribe, getSavedConfig, getSavedConfig);
  useEffect(() => { void loadSiteConfig(); }, []);
  return v;
}

export function useSiteConfig(): SiteConfig {
  const v = useSyncExternalStore(subscribe, getSiteConfig, getSiteConfig);
  useEffect(() => { void loadSiteConfig(); }, []);
  return v;
}

/** Mətn çəkicisi: admin dəyəri varsa o, yoxsa kod daxilindəki standart. `{ad}` yer tutucuları vars ilə doldurulur. */
export function useText(): (key: string, vars?: Record<string, string | number>) => string {
  const { texts } = useSiteConfig();
  return useCallback((key, vars) => fillVars(texts[key] ?? TEXT_DEFAULTS[key] ?? key, vars), [texts]);
}

export const useThemeConfig = () => useSiteConfig().theme;
export const useFeatures = () => useSiteConfig().features;
export const useHomeConfig = () => useSiteConfig().home;
export const useNavItems = () => useSiteConfig().nav;

/** Brend: qurumun adı və loqo/ixtisas qaydaları. */
export function useBranding() {
  const b = useSiteConfig().branding;
  const orgName = b.orgName || ADPK_DEFAULT_NAME;
  return { ...b, orgName, topStripText: b.topStripText || `${orgName} · Sosial iş şöbəsi` };
}
