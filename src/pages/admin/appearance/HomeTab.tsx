import { Plus, RotateCcw } from 'lucide-react';
import { Button, CheckField, TextField } from '@/components/ui';
import { DEFAULT_QUICK_LINKS, HOME_SECTION_LABELS, ICON_NAMES, isSafeUrl, type HomeConfig, type IconName, type QuickLink } from '@/lib/siteConfig';
import { moveItem, newId, Panel, RowActions, selectCls, type TabProps } from './shared';

export function HomeTab({ draft, update }: TabProps) {
  const h = draft.home;
  const set = (p: Partial<HomeConfig>) => update((d) => ({ ...d, home: { ...d.home, ...p } }));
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
