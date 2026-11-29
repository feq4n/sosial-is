import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import {
  ANNOUNCEMENT_CAT_KEYS, CAT_TONES, DEFAULT_BELLS, DEFAULT_CATEGORIES, EVENT_CAT_KEYS, TIME_RE,
  type BellSlot, type CatTone, type CategoriesConfig, type CategoryDef,
} from '@/lib/siteConfig';
import { Panel, selectCls, type TabProps } from './shared';

function CategoryRows<K extends string>({ title, keys, value, defaults, onChange }: {
  title: string; keys: readonly K[]; value: Record<K, CategoryDef>; defaults: Record<K, CategoryDef>; onChange: (v: Record<K, CategoryDef>) => void;
}) {
  const patch = (k: K, p: Partial<CategoryDef>) => onChange({ ...value, [k]: { ...value[k], ...p } });
  return (
    <Panel title={title} text="Kateqoriyanın açarı sabitdir (bazaya bağlıdır); adı və rəngi dəyişə bilərsiniz.">
      <ul className="grid gap-3">
        {keys.map((k) => (
          <li key={k} className="grid gap-2 rounded-xl border border-line bg-surface-2/50 p-3 sm:grid-cols-[1fr_11rem_auto] sm:items-center">
            <input aria-label={`${defaults[k].label}: ad`} value={value[k].label} maxLength={30} onChange={(e) => patch(k, { label: e.target.value })} className={selectCls} />
            <select aria-label={`${defaults[k].label}: rəng`} value={value[k].tone} onChange={(e) => patch(k, { tone: e.target.value as CatTone })} className={selectCls}>
              {CAT_TONES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <Badge tone={value[k].tone}>{value[k].label.trim() || defaults[k].label}</Badge>
          </li>
        ))}
      </ul>
      <div><Button variant="ghost" onClick={() => onChange(defaults)}><RotateCcw className="size-4" aria-hidden />Standart</Button></div>
    </Panel>
  );
}

export function ContentTab({ draft, update }: TabProps) {
  const cats = draft.categories;
  const setCats = (p: Partial<CategoriesConfig>) => update((d) => ({ ...d, categories: { ...d.categories, ...p } }));
  const bells = draft.schedule.bells;
  const setBells = (b: BellSlot[]) => update((d) => ({ ...d, schedule: { bells: b } }));
  const patchBell = (i: number, p: Partial<BellSlot>) => setBells(bells.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const addBell = (shift: 1 | 2) => {
    const used = bells.filter((b) => b.shift === shift).map((b) => b.lesson);
    setBells([...bells, { shift, lesson: Math.min(12, (used.length ? Math.max(...used) : 0) + 1), start: '09:00', end: '10:20' }]);
  };
  const bad = (b: BellSlot) => !TIME_RE.test(b.start) || !TIME_RE.test(b.end) || b.start >= b.end;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <CategoryRows title="Elan kateqoriyaları" keys={ANNOUNCEMENT_CAT_KEYS} value={cats.announcements} defaults={DEFAULT_CATEGORIES.announcements} onChange={(v) => setCats({ announcements: v })} />
      <CategoryRows title="Tədbir kateqoriyaları" keys={EVENT_CAT_KEYS} value={cats.events} defaults={DEFAULT_CATEGORIES.events} onChange={(v) => setCats({ events: v })} />
      <div className="lg:col-span-2">
        <Panel title="Zəng cədvəli" text="Dərs saatları. Dərs cədvəlinin Excel idxalı bu saatlara görə yoxlanılır; artıq yüklənmiş cədvəl dəyişmir. Dərs cədvəli səhifəsində də göstərilir.">
          <div className="grid gap-6 md:grid-cols-2">
            {([1, 2] as const).map((shift) => (
              <section key={shift} aria-label={`${shift}-ci növbə`} className="grid h-fit gap-2">
                <h3 className="eyebrow">{shift}-ci növbə</h3>
                {bells.map((b, i) => b.shift !== shift ? null : (
                  <div key={`${b.shift}-${i}`} className="grid grid-cols-[3.5rem_1fr_1fr_auto] items-center gap-2">
                    <input type="number" min={1} max={12} aria-label={`${shift}-ci növbə, sətir ${i + 1}: dərs №`} value={b.lesson} onChange={(e) => patchBell(i, { lesson: Math.min(12, Math.max(1, Math.round(Number(e.target.value)) || 1)) })} className={selectCls} />
                    <input type="time" aria-label={`${shift}-ci növbə ${b.lesson}-ci dərs: başlama`} value={b.start} onChange={(e) => patchBell(i, { start: e.target.value })} className={`${selectCls} ${bad(b) ? 'border-danger' : ''}`} />
                    <input type="time" aria-label={`${shift}-ci növbə ${b.lesson}-ci dərs: bitmə`} value={b.end} onChange={(e) => patchBell(i, { end: e.target.value })} className={`${selectCls} ${bad(b) ? 'border-danger' : ''}`} />
                    <button type="button" aria-label={`${shift}-ci növbə ${b.lesson}-ci dərsi sil`} onClick={() => setBells(bells.filter((_, j) => j !== i))} className="grid size-10 place-items-center rounded-lg border border-line text-muted transition hover:text-danger"><Trash2 className="size-4" aria-hidden /></button>
                  </div>
                ))}
                <div><Button variant="secondary" size="sm" disabled={bells.filter((b) => b.shift === shift).length >= 12} onClick={() => addBell(shift)}><Plus className="size-4" aria-hidden />Dərs əlavə et</Button></div>
              </section>
            ))}
          </div>
          <div><Button variant="ghost" onClick={() => setBells(DEFAULT_BELLS)}><RotateCcw className="size-4" aria-hidden />Rəsmi standart cədvəl</Button></div>
        </Panel>
      </div>
    </div>
  );
}
