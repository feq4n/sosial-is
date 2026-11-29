import { ArrowRight } from 'lucide-react';
import { useAsync } from '@/hooks/useAsync';
import type { DiffItem } from '@/lib/configDiff';

const MAX_SHOWN = 40;

/** Fərq siyahısı: “Rəng (açıq rejim): Əsas rəng   #087a50 → #1d4ed8”. */
export function DiffList({ items }: { items: DiffItem[] }) {
  if (!items.length) return <p className="text-sm text-muted">Fərq tapılmadı: hazırkı vəziyyət bu versiya ilə eynidir.</p>;
  const shown = items.slice(0, MAX_SHOWN);
  return (
    <ul className="grid gap-1.5" aria-label="Dəyişikliklər">
      {shown.map((d, i) => (
        <li key={`${d.key}-${i}`} className="rounded-lg border border-line bg-surface px-3 py-2 text-sm">
          <p className="font-semibold">{d.label}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 break-words">
            <span className="text-muted line-through decoration-muted/60">{d.from}</span>
            <ArrowRight className="size-3.5 shrink-0 text-muted" aria-hidden />
            <span className="font-semibold text-brand">{d.to}</span>
          </p>
        </li>
      ))}
      {items.length > MAX_SHOWN && <li className="text-xs text-muted">… və daha {items.length - MAX_SHOWN} dəyişiklik</li>}
    </ul>
  );
}

/** Fərqi lazım olanda yükləyir (snapshot-lar böyük ola bilər, siyahı açılanda yox, “Nələr dəyişib” basılanda gətirilir). */
export function LoadedDiff({ load, deps }: { load: () => Promise<DiffItem[]>; deps: unknown[] }) {
  const { data, loading, error, reload } = useAsync(load, deps);
  if (loading) return <p role="status" className="text-sm text-muted">Yüklənir…</p>;
  if (error) return <p role="alert" className="text-sm font-semibold text-danger">{error} <button type="button" className="underline" onClick={reload}>Yenidən yoxla</button></p>;
  return <DiffList items={data ?? []} />;
}
