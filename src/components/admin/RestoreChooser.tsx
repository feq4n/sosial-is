import { useEffect, useMemo } from 'react';
import { CheckField } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import type { DiffItem } from '@/lib/configDiff';
import { CONFIG_KEYS, CONFIG_KEY_LABELS, type ConfigKey } from '@/lib/siteConfig';
import { DiffList } from './DiffList';

/**
 * Geri qayıdanda nə dəyişəcək: bölmələr üzrə qruplaşdırılmış fərq. Hər bölmə qutusu ilə seçilir;
 * seçilməyən bölmələr hazırkı vəziyyətdə qalır. Yüklənəndə bütün bölmələr seçilir.
 */
export function RestoreChooser({ load, deps, selected, onSelect }: { load: () => Promise<DiffItem[]>; deps: unknown[]; selected: ConfigKey[]; onSelect: (keys: ConfigKey[], total: number) => void }) {
  const { data, loading, error, reload } = useAsync(load, deps);
  const groups = useMemo(() => {
    const m = new Map<ConfigKey, DiffItem[]>();
    for (const d of data ?? []) m.set(d.key, [...(m.get(d.key) ?? []), d]);
    return CONFIG_KEYS.filter((k) => m.has(k)).map((k) => ({ key: k, items: m.get(k)! }));
  }, [data]);

  useEffect(() => { if (data) onSelect(groups.map((g) => g.key), groups.length); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <p role="status" className="mt-4 text-sm text-muted">Fərq hesablanır…</p>;
  if (error) return <p role="alert" className="mt-4 text-sm font-semibold text-danger">{error} <button type="button" className="underline" onClick={reload}>Yenidən yoxla</button></p>;
  if (!groups.length) return <p className="mt-4 text-sm text-muted">Fərq yoxdur: hazırkı vəziyyət bu versiya ilə eynidir.</p>;

  const toggle = (k: ConfigKey, on: boolean) => onSelect(on ? [...selected, k] : selected.filter((x) => x !== k), groups.length);
  return (
    <div className="mt-4 grid max-h-80 gap-3 overflow-y-auto" aria-label="Qayıdanda nə dəyişəcək">
      <p className="text-sm font-semibold">Qaytarılacaq bölmələri seçin:</p>
      {groups.map((g) => (
        <section key={g.key} className="grid gap-2 rounded-xl border border-line p-3">
          <CheckField label={`${CONFIG_KEY_LABELS[g.key]} (${g.items.length})`} checked={selected.includes(g.key)} onChange={(e) => toggle(g.key, e.target.checked)} />
          <DiffList items={g.items} />
        </section>
      ))}
    </div>
  );
}
