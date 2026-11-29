import { useRef, useState } from 'react';
import { ImageUp, RotateCcw } from 'lucide-react';
import { Button, ErrorBanner, SelectField, TextField, CheckField } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { ADPK_DEFAULT_NAME, type BrandingConfig, type LogoShape } from '@/lib/siteConfig';
import { uploadSiteAsset } from '@/services/siteConfig';
import { friendlyError } from '@/utils/errors';
import { PHOTO_ACCEPT } from '@/utils/upload';
import { Panel, type TabProps } from './shared';

function ImagePicker({ label, url, fallback, onUrl, previewClass }: { label: string; url: string; fallback: string; onUrl: (u: string) => void; previewClass: string }) {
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
        <img src={url || fallback} alt="" className={`${previewClass} rounded-lg border border-line bg-white object-contain`} />
        <input ref={ref} type="file" accept={PHOTO_ACCEPT} className="sr-only" aria-label={`${label}: fayl seç`} onChange={(e) => void pick(e.target.files?.[0])} />
        <Button variant="secondary" loading={busy} onClick={() => ref.current?.click()}><ImageUp className="size-4" aria-hidden />Yüklə</Button>
        {url && <Button variant="ghost" onClick={() => onUrl('')}><RotateCcw className="size-4" aria-hidden />Standart</Button>}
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
    </div>
  );
}
