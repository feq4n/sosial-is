import { Plus } from 'lucide-react';
import { Badge, Button, CheckField, SelectField, TextArea, TextField } from '@/components/ui';
import { BANNER_QUEUE_MAX, isBannerLive, isSafeUrl, type BannerTone, type FeaturesConfig, type MaintenanceConfig, type QueuedBanner } from '@/lib/siteConfig';
import { isoToLocal, localToIso, moveItem, Panel, RowActions, type TabProps } from './shared';

export function FeaturesTab({ draft, update }: TabProps) {
  const f = draft.features;
  const set = (p: Partial<FeaturesConfig>) => update((d) => ({ ...d, features: { ...d.features, ...p } }));
  const setMaint = (p: Partial<MaintenanceConfig>) => set({ maintenance: { ...f.maintenance, ...p } });
  const setBanner = (p: Partial<FeaturesConfig['banner']>) => set({ banner: { ...f.banner, ...p } });
  const queue = f.bannerQueue;
  const setQueue = (q: QueuedBanner[]) => set({ bannerQueue: q });
  const patchQ = (i: number, p: Partial<QueuedBanner>) => setQueue(queue.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const addQ = () => {
    let n = queue.length + 1;
    while (queue.some((x) => x.id === `b${n}`)) n++;
    setQueue([...queue, { id: `b${n}`, enabled: true, text: '', url: '', tone: 'brand', startsAt: '', endsAt: '' }]);
  };
  const toggle = (key: Exclude<keyof FeaturesConfig, 'banner' | 'bannerQueue' | 'maintenance'>, label: string) => (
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
        <Panel title="Zolaq növbəsi (planlanmış zolaqlar)" text="Qəbul, imtahan, tətil kimi zolaqları əvvəlcədən tarixlə planlayın: hər biri vaxtı çatanda özü görünür, bitəndə itir. Eyni anda bir zolaq göstərilir: əvvəlcə yuxarıdakı əsas zolaq, görünmürsə bu siyahıdan vaxtı çatmış ilk zolaq (sıra vacibdir).">
          {!queue.length && <p className="text-sm text-muted">Hələ planlanmış zolaq yoxdur.</p>}
          <ul className="grid gap-3">
            {queue.map((q, i) => {
              const nm = `Zolaq ${i + 1}`;
              const state = !q.enabled || !q.text.trim() ? null : isBannerLive(q) ? 'live' : q.startsAt && Date.now() < Date.parse(q.startsAt) ? 'wait' : 'ended';
              return (
                <li key={q.id} className="grid gap-3 rounded-xl border border-line bg-surface-2/50 p-4" aria-label={nm}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <CheckField label={`${nm} aktiv`} checked={q.enabled} onChange={(e) => patchQ(i, { enabled: e.target.checked })} />
                      {state === 'live' && <Badge tone="success">Növbədə, vaxtı çatıb</Badge>}
                      {state === 'wait' && <Badge tone="warn">Gözləyir</Badge>}
                      {state === 'ended' && <Badge>Müddəti bitib</Badge>}
                    </div>
                    <RowActions name={nm} first={i === 0} last={i === queue.length - 1} onUp={() => setQueue(moveItem(queue, i, -1))} onDown={() => setQueue(moveItem(queue, i, 1))} onRemove={() => setQueue(queue.filter((_, j) => j !== i))} />
                  </div>
                  <TextField label={`${nm}: mətn`} maxLength={300} value={q.text} onChange={(e) => patchQ(i, { text: e.target.value })} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TextField label={`${nm}: keçid (ixtiyari)`} maxLength={300} placeholder="/events və ya https://…" value={q.url} onChange={(e) => patchQ(i, { url: e.target.value })}
                      error={q.url.trim() && !isSafeUrl(q.url.trim()) ? '/ və ya https:// ilə başlamalıdır' : undefined} />
                    <SelectField label={`${nm}: rəng`} value={q.tone} onChange={(e) => patchQ(i, { tone: e.target.value as BannerTone })}>
                      <option value="brand">Əsas rəng</option><option value="warn">Xəbərdarlıq</option><option value="danger">Təcili (qırmızı)</option>
                    </SelectField>
                    <TextField label={`${nm}: başlama vaxtı`} type="datetime-local" value={isoToLocal(q.startsAt)} onChange={(e) => patchQ(i, { startsAt: localToIso(e.target.value) })} hint="Boş = dərhal" />
                    <TextField label={`${nm}: bitmə vaxtı`} type="datetime-local" value={isoToLocal(q.endsAt)} onChange={(e) => patchQ(i, { endsAt: localToIso(e.target.value) })} hint="Boş = əl ilə söndürənədək"
                      error={q.startsAt && q.endsAt && Date.parse(q.endsAt) <= Date.parse(q.startsAt) ? 'Bitmə başlamadan sonra olmalıdır' : undefined} />
                  </div>
                </li>
              );
            })}
          </ul>
          <div><Button variant="secondary" size="sm" onClick={addQ} disabled={queue.length >= BANNER_QUEUE_MAX}><Plus className="size-4" aria-hidden />Zolaq əlavə et</Button></div>
        </Panel>
      </div>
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
