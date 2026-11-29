import { Clock } from 'lucide-react';
import { Card } from '@/components/ui';
import { useScheduleConfig } from '@/services/siteConfig';

/** Zəng cədvəli (admin: Görünüş → Kateqoriya və zəng). Növbə başına bir sütun. */
export function BellSchedule() {
  const { bells } = useScheduleConfig();
  const shifts = ([1, 2] as const).map((n) => ({ n, rows: bells.filter((b) => b.shift === n) })).filter((x) => x.rows.length);
  if (!shifts.length) return null;
  return (
    <Card className="mt-10 p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold"><Clock className="size-5 text-brand" aria-hidden />Zəng cədvəli</h2>
      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        {shifts.map(({ n, rows }) => (
          <section key={n} aria-label={`${n}-ci növbə`}>
            <h3 className="eyebrow">{n}-ci növbə</h3>
            <ul className="mt-2 divide-y divide-line text-sm">
              {rows.map((b) => (
                <li key={b.lesson} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-muted">{b.lesson}-ci dərs</span>
                  <span className="tabular font-semibold">{b.start} – {b.end}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Card>
  );
}
