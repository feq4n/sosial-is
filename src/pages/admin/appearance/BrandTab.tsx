import { useRef, useState } from 'react';
import { ImageUp, Plus, RotateCcw } from 'lucide-react';
import { Button, ErrorBanner, SelectField, TextField, CheckField } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { ADPK_DEFAULT_NAME, SOCIAL_KEYS, SOCIAL_PLATFORMS, type BrandingConfig, type LogoShape, type SocialLink, type SocialPlatform } from '@/lib/siteConfig';
import { uploadSiteAsset } from '@/services/siteConfig';
import { friendlyError } from '@/utils/errors';
import { PHOTO_ACCEPT } from '@/utils/upload';
import { moveItem, newId, Panel, RowActions, selectCls, type TabProps } from './shared';

export function ImagePicker({ label, url, fallback, onUrl, previewClass, resetLabel = 'Standart' }: { label: string; url: string; fallback: string; onUrl: (u: string) => void; previewClass: string; resetLabel?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const toast = useToast();
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true); setErr('');
    try { const r = await uploadSiteAsset(f); onUrl(r.url); toast.success('Şəkil yükləndi. Saxlamaq üçün “Yadda saxla” düyməsinə basın.'); }
    catch (e) { setErr(friendlyError(e)); } finally { setBusy(false); if (ref.current) ref.current.value = ''; }
  };
  return (
    <div className="grid gap-2">
      <p className="text-sm font-semibold">{label}</p>
      <div className="flex items-center gap-3">
        {url || fallback
          ? <img src={url || fallback} alt="" className={`${previewClass} rounded-lg border border-line bg-white object-contain`} />
          : <span aria-hidden className={`${previewClass} rounded-lg border border-dashed border-line`} />}
        <input ref={ref} type="file" accept={PHOTO_ACCEPT} className="sr-only" aria-label={`${label}: fayl seç`} onChange={(e) => void pick(e.target.files?.[0])} />
        <Button variant="secondary" loading={busy} onClick={() => ref.current?.click()}><ImageUp className="size-4" aria-hidden />Yüklə</Button>
        {url && <Button variant="ghost" onClick={() => onUrl('')}><RotateCcw className="size-4" aria-hidden />{resetLabel}</Button>}
      </div>
      <p className="text-xs text-muted">JPG, PNG və ya WEBP, ən çox 2 MB.</p>
      {err && <ErrorBanner>{err}</ErrorBanner>}
    </div>
  );
}

export function BrandTab({ draft, update }: TabProps) {
  const b = draft.branding;
  const set = (p: Partial<BrandingConfig>) => update((d) => ({ ...d, branding: { ...d.branding, ...p } }));
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title="Loqo və ikon">
        <ImagePicker label="Loqo" url={b.logoUrl} fallback="/logo-profile.png" onUrl={(u) => set({ logoUrl: u })} previewClass="size-16" />
        <ImagePicker label="Brauzer ikonu (favicon)" url={b.faviconUrl} fallback="/favicon-32.png" onUrl={(u) => set({ faviconUrl: u })} previewClass="size-10" />
        <SelectField label="Loqonun forması" value={b.logoShape} onChange={(e) => set({ logoShape: e.target.value as LogoShape })}>
          <option value="round">Dairəvi</option><option value="square">Kvadrat (yumşaq künclər)</option><option value="none">Loqo göstərilməsin</option>
        </SelectField>
        <CheckField label="Loqonun yanında saytın adı göstərilsin" checked={b.showSiteName} onChange={(e) => set({ showSiteName: e.target.checked })} />
        <p className="text-xs text-muted">PWA ikonu (ana ekrana əlavə) və paylaşım şəkli (og-image) quraşdırma faylları olduğundan burada dəyişmir.</p>
      </Panel>
      <Panel title="Qurum">
        <TextField label="Qurumun adı" maxLength={120} placeholder={ADPK_DEFAULT_NAME} value={b.orgName} onChange={(e) => set({ orgName: e.target.value })} hint="Ana səhifə, footer və giriş səhifələrində göstərilir. Boş = standart." />
        <TextField label="Yuxarı zolağın mətni" maxLength={160} placeholder={`${b.orgName || ADPK_DEFAULT_NAME} · Sosial iş şöbəsi`} value={b.topStripText} onChange={(e) => set({ topStripText: e.target.value })} />
      </Panel>
      <div className="lg:col-span-2">
        <Panel title="Sosial şəbəkələr" text="Footer-də, Əlaqə səhifəsində və texniki iş səhifəsində göstərilir. Keçid https:// ilə başlamalıdır (məs. https://instagram.com/adpk, https://t.me/kanal). Ən çox 8.">
          <ul className="grid gap-3">
            {b.social.map((s, i) => {
              const bad = !/^https:\/\/[^\s\\]+$/.test(s.url.trim());
              const patch = (p: Partial<SocialLink>) => set({ social: b.social.map((x, j) => (j === i ? { ...x, ...p } : x)) });
              return (
                <li key={s.id} className="grid gap-3 rounded-xl border border-line bg-surface-2/50 p-3 md:grid-cols-[11rem_1fr_auto_auto] md:items-start">
                  <select aria-label={`Şəbəkə ${i + 1}: növ`} value={s.platform} onChange={(e) => patch({ platform: e.target.value as SocialPlatform })} className={selectCls}>
                    {SOCIAL_KEYS.map((k) => <option key={k} value={k}>{SOCIAL_PLATFORMS[k]}</option>)}
                  </select>
                  <div>
                    <input aria-label={`Şəbəkə ${i + 1}: keçid`} value={s.url} maxLength={300} placeholder="https://…" onChange={(e) => patch({ url: e.target.value })} className={`${selectCls} ${bad ? 'border-danger' : ''}`} />
                    {bad && <p role="alert" className="mt-1 text-xs font-semibold text-danger">https:// ilə başlamalıdır</p>}
                  </div>
                  <CheckField label="Göstər" checked={s.visible} onChange={(e) => patch({ visible: e.target.checked })} />
                  <RowActions name={SOCIAL_PLATFORMS[s.platform]} first={i === 0} last={i === b.social.length - 1}
                    onUp={() => set({ social: moveItem(b.social, i, -1) })} onDown={() => set({ social: moveItem(b.social, i, 1) })} onRemove={() => set({ social: b.social.filter((_, j) => j !== i) })} />
                </li>
              );
            })}
          </ul>
          <div><Button variant="secondary" disabled={b.social.length >= 8} onClick={() => set({ social: [...b.social, { id: newId('s'), platform: 'instagram', url: 'https://', visible: true }] })}><Plus className="size-4" aria-hidden />Şəbəkə əlavə et</Button></div>
        </Panel>
      </div>
    </div>
  );
}
