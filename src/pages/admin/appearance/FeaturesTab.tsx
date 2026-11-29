import { Badge, CheckField, SelectField, TextArea, TextField } from '@/components/ui';
import { isBannerLive, isSafeUrl, type BannerTone, type FeaturesConfig, type MaintenanceConfig } from '@/lib/siteConfig';
import { isoToLocal, localToIso, Panel, type TabProps } from './shared';

export function FeaturesTab({ draft, update }: TabProps) {
  const f = draft.features;
  const set = (p: Partial<FeaturesConfig>) => update((d) => ({ ...d, features: { ...d.features, ...p } }));
  const setMaint = (p: Partial<MaintenanceConfig>) => set({ maintenance: { ...f.maintenance, ...p } });
  const setBanner = (p: Partial<FeaturesConfig['banner']>) => set({ banner: { ...f.banner, ...p } });
  const toggle = (key: Exclude<keyof FeaturesConfig, 'banner' | 'maintenance'>, label: string) => (
    <CheckField label={label} checked={f[key]} onChange={(e) => set({ [key]: e.target.checked })} />
  );
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title="Funksiyaları aç / bağla">
        {toggle('registration', 'Yeni istifadəçi qeydiyyatı açıq olsun')}
        {toggle('chatWidget', 'Sosial İş AI söhbət düyməsi mövcud olsun')}
        {toggle('themeToggle', 'Açıq/tünd tema düyməsi göstərilsin')}
        {toggle('installPrompt', 'Tətbiq kimi quraşdırma təklifi göstərilsin')}
        {toggle('topStrip', 'Yuxarıdakı qurum zolağı göstərilsin')}
        {toggle('stickyHeader', 'Yuxarı menyu səhifə ilə birlikdə sürüşməyib yerində qalsın')}
        {toggle('footerInstitutionCard', 'Footer-də qurum kartı göstərilsin')}
        <p className="text-xs text-muted">Söhbət düyməsini hamıya açmaq üçün ayrıca server tənzimləməsi (CHAT_PUBLIC) də lazımdır; burada yalnız bağlaya bilərsiniz.</p>
      </Panel>
      <Panel title="Elan zolağı" text="Bütün ictimai səhifələrin yuxarısında görünən zolaq (məs. texniki iş, qəbul tarixi).">
        <CheckField label="Zolaq aktiv olsun" checked={f.banner.enabled} onChange={(e) => setBanner({ enabled: e.target.checked })} />
        <TextField label="Mətn" maxLength={300} value={f.banner.text} onChange={(e) => setBanner({ text: e.target.value })} />
        <TextField label="Keçid (ixtiyari)" maxLength={300} placeholder="/events və ya https://…" value={f.banner.url} onChange={(e) => setBanner({ url: e.target.value })}
          error={f.banner.url.trim() && !isSafeUrl(f.banner.url.trim()) ? '/ və ya https:// ilə başlamalıdır' : undefined} />
        <SelectField label="Rəng" value={f.banner.tone} onChange={(e) => setBanner({ tone: e.target.value as BannerTone })}>
          <option value="brand">Əsas rəng</option><option value="warn">Xəbərdarlıq</option><option value="danger">Təcili (qırmızı)</option>
        </SelectField>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Başlama vaxtı (ixtiyari)" type="datetime-local" value={isoToLocal(f.banner.startsAt)} onChange={(e) => setBanner({ startsAt: localToIso(e.target.value) })} hint="Boş = dərhal" />
          <TextField label="Bitmə vaxtı (ixtiyari)" type="datetime-local" value={isoToLocal(f.banner.endsAt)} onChange={(e) => setBanner({ endsAt: localToIso(e.target.value) })} hint="Boş = əl ilə söndürənədək"
            error={f.banner.startsAt && f.banner.endsAt && Date.parse(f.banner.endsAt) <= Date.parse(f.banner.startsAt) ? 'Bitmə başlamadan sonra olmalıdır' : undefined} />
        </div>
        {f.banner.enabled && f.banner.text && (isBannerLive(f.banner)
          ? <Badge tone="success">İndi saytda görünür</Badge>
          : <Badge tone="warn">{f.banner.startsAt && Date.now() < Date.parse(f.banner.startsAt) ? 'Hələ başlamayıb: vaxtı çatanda avtomatik görünəcək' : 'Müddəti bitib: saytda görünmür'}</Badge>)}
        <p className="text-xs text-muted">Vaxt cihazınızın saat qurşağı ilə daxil edilir. Zolaq başlama və bitmə anında səhifəni yeniləmədən avtomatik görünür və itir.</p>
      </Panel>
      <div className="lg:col-span-2">
        <Panel title="Texniki iş rejimi" text="Aktiv olduqda admin və redaktordan başqa hamı yalnız aşağıdakı mətni görür (giriş səhifəsi açıq qalır ki, siz daxil ola biləsiniz). Bu, interfeysi bağlayır; verilənlərin özü Supabase səviyyəsində qorunmağa davam edir.">
          <CheckField label="Texniki iş rejimi aktiv olsun" checked={f.maintenance.enabled} onChange={(e) => setMaint({ enabled: e.target.checked })} />
          <TextField label="Başlıq" maxLength={120} value={f.maintenance.title} onChange={(e) => setMaint({ title: e.target.value })} />
          <TextArea label="Mətn" rows={3} maxLength={600} value={f.maintenance.message} onChange={(e) => setMaint({ message: e.target.value })} />
        </Panel>
      </div>
    </div>
  );
}
