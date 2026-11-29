import { Plus, RotateCcw } from 'lucide-react';
import { Button, CheckField, SelectField, TextField } from '@/components/ui';
import { mix, readableOn } from '@/lib/color';
import { DEFAULT_HERO, DEFAULT_QUICK_LINKS, HOME_SECTION_LABELS, ICON_NAMES, isSafeUrl, type HeroBgConfig, type HeroMode, type HomeConfig, type IconName, type QuickLink } from '@/lib/siteConfig';
import { ImagePicker } from './BrandTab';
import { ColorInput, moveItem, newId, Panel, RowActions, selectCls, type TabProps } from './shared';

export function HomeTab({ draft, update }: TabProps) {
  const h = draft.home;
  const set = (p: Partial<HomeConfig>) => update((d) => ({ ...d, home: { ...d.home, ...p } }));
  const setHero = (p: Partial<HeroBgConfig>) => set({ hero: { ...h.hero, ...p } });
  const setQuick = (fn: (q: QuickLink[]) => QuickLink[]) => set({ quickLinks: fn(h.quickLinks) });
  const patchQuick = (i: number, p: Partial<QuickLink>) => setQuick((q) => q.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const setCount = (k: keyof HomeConfig['counts'], v: string) => set({ counts: { ...h.counts, [k]: Math.min(12, Math.max(1, Math.round(Number(v)) || 1)) } });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title="Bölmələrin sırası" text="Ana səhifədəki bölmələri yuxarı-aşağı sürüşdürün və ya gizlədin.">
        <ul className="grid gap-2">
          {h.sections.map((s, i) => (
            <li key={s.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/50 p-3">
              <span className="min-w-0 flex-1 text-sm font-semibold">{HOME_SECTION_LABELS[s.id]}</span>
              <CheckField label="Göstər" checked={s.visible} onChange={(e) => set({ sections: h.sections.map((x, j) => (j === i ? { ...x, visible: e.target.checked } : x)) })} />
              <RowActions name={HOME_SECTION_LABELS[s.id]} first={i === 0} last={i === h.sections.length - 1}
                onUp={() => set({ sections: moveItem(h.sections, i, -1) })} onDown={() => set({ sections: moveItem(h.sections, i, 1) })} />
            </li>
          ))}
        </ul>
      </Panel>

      <div className="grid h-fit gap-6">
        <Panel title="Giriş bölməsi">
          <CheckField label="Qurum adı ilə nişan göstərilsin" checked={h.showInstitutionChip} onChange={(e) => set({ showInstitutionChip: e.target.checked })} />
          <CheckField label="“Bu gün” dərs kartı göstərilsin" checked={h.showTodayPanel} onChange={(e) => set({ showTodayPanel: e.target.checked })} />
          <CheckField label="Say göstəriciləri (material, tədbir sayı) göstərilsin" checked={h.showStats} onChange={(e) => set({ showStats: e.target.checked })} />
        </Panel>
        <Panel title="Giriş bölməsinin fonu" text="Standart fon, öz şəkliniz və ya iki rəngli gradient. Mətn rəngi fona görə avtomatik seçilir (şəkildə tünd qat əlavə olunur).">
          <SelectField label="Fon növü" value={h.hero.mode} onChange={(e) => setHero({ mode: e.target.value as HeroMode })}>
            <option value="default">Standart</option><option value="image">Şəkil</option><option value="gradient">Gradient</option>
          </SelectField>
          {h.hero.mode === 'image' && (
            <>
              <ImagePicker label="Fon şəkli" url={h.hero.imageUrl} fallback="" resetLabel="Sil" previewClass="h-20 w-36" onUrl={(u) => setHero({ imageUrl: u })} />
              <label className="grid gap-1.5 text-sm font-semibold">Tünd qatın qüvvəsi: {h.hero.overlay}%
                <input type="range" min={0} max={80} step={5} value={h.hero.overlay} onChange={(e) => setHero({ overlay: Number(e.target.value) })} />
              </label>
              <p className="text-xs text-muted">Geniş (ən az 1600 px) və mətnin oxunmasına mane olmayan şəkil seçin. Şəkil qarşısında yazı həmişə ağ göstərilir.</p>
            </>
          )}
          {h.hero.mode === 'gradient' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <ColorInput label="Başlanğıc rəngi" value={h.hero.from} onChange={(v) => setHero({ from: v })} />
                <ColorInput label="Son rəng" value={h.hero.to} onChange={(v) => setHero({ to: v })} />
              </div>
              <TextField label="Bucaq (dərəcə)" type="number" min={0} max={360} value={h.hero.angle} onChange={(e) => setHero({ angle: Math.min(360, Math.max(0, Math.round(Number(e.target.value)) || 0)) })} />
              <div aria-hidden className="grid h-20 place-items-center rounded-xl border border-line text-lg font-extrabold" style={{ backgroundImage: `linear-gradient(${h.hero.angle}deg, ${h.hero.from}, ${h.hero.to})`, color: readableOn(mix(h.hero.from, h.hero.to, 0.5)) }}>Giriş bölməsi</div>
              <div><Button variant="ghost" onClick={() => setHero({ from: DEFAULT_HERO.from, to: DEFAULT_HERO.to, angle: DEFAULT_HERO.angle })}><RotateCcw className="size-4" aria-hidden />Standart rənglər</Button></div>
            </>
          )}
        </Panel>
        <Panel title="Hər bölmədə neçə element" text="1 ilə 12 arasında.">
          <div className="grid grid-cols-3 gap-3">
            <TextField label="Elanlar" type="number" min={1} max={12} value={h.counts.announcements} onChange={(e) => setCount('announcements', e.target.value)} />
            <TextField label="Materiallar" type="number" min={1} max={12} value={h.counts.materials} onChange={(e) => setCount('materials', e.target.value)} />
            <TextField label="Tədbirlər" type="number" min={1} max={12} value={h.counts.events} onChange={(e) => setCount('events', e.target.value)} />
          </div>
        </Panel>
      </div>

      <div className="lg:col-span-2">
        <Panel title="Sürətli keçidlər" text="Ana səhifədəki kvadrat düymələr (ən çox 8). Keçid /ünvan və ya https:// ilə başlamalıdır.">
          <ul className="grid gap-3">
            {h.quickLinks.map((q, i) => {
              const bad = !isSafeUrl(q.to.trim());
              return (
                <li key={q.id} className="grid gap-3 rounded-xl border border-line bg-surface-2/50 p-3 md:grid-cols-[1fr_1.2fr_1fr_9rem_auto] md:items-start">
                  <input aria-label={`Keçid ${i + 1}: başlıq`} value={q.title} maxLength={40} placeholder="Başlıq" onChange={(e) => patchQuick(i, { title: e.target.value })} className={selectCls} />
                  <input aria-label={`Keçid ${i + 1}: qısa izah`} value={q.text} maxLength={80} placeholder="Qısa izah (ixtiyari)" onChange={(e) => patchQuick(i, { text: e.target.value })} className={selectCls} />
                  <div>
                    <input aria-label={`Keçid ${i + 1}: ünvan`} value={q.to} maxLength={300} placeholder="/ünvan" onChange={(e) => patchQuick(i, { to: e.target.value })} className={`${selectCls} ${bad ? 'border-danger' : ''}`} />
                    {bad && <p role="alert" className="mt-1 text-xs font-semibold text-danger">/ və ya https:// ilə başlamalıdır</p>}
                  </div>
                  <select aria-label={`Keçid ${i + 1}: ikon`} value={q.icon} onChange={(e) => patchQuick(i, { icon: e.target.value as IconName })} className={selectCls}>
                    {ICON_NAMES.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <RowActions name={q.title || `Keçid ${i + 1}`} first={i === 0} last={i === h.quickLinks.length - 1}
                    onUp={() => setQuick((l) => moveItem(l, i, -1))} onDown={() => setQuick((l) => moveItem(l, i, 1))} onRemove={() => setQuick((l) => l.filter((_, j) => j !== i))} />
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" disabled={h.quickLinks.length >= 8} onClick={() => setQuick((l) => [...l, { id: newId('q'), title: '', text: '', to: '/', icon: 'Link' }])}><Plus className="size-4" aria-hidden />Keçid əlavə et</Button>
            <Button variant="ghost" onClick={() => setQuick(() => DEFAULT_QUICK_LINKS)}><RotateCcw className="size-4" aria-hidden />Standartı bərpa et</Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
