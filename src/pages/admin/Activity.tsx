import { useState } from 'react';
import { Clock, UserRound } from 'lucide-react';
import { Badge, Card, EmptyState, ErrorState, ListSkeleton, PageHeader } from '@/components/ui';
import { LoadedDiff } from '@/components/admin/DiffList';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { CONFIG_KEY_LABELS } from '@/lib/siteConfig';
import { isConfigured } from '@/lib/supabase';
import { diffForVersion, listConfigHistory } from '@/services/siteConfig';
import { formatDateTime } from '@/utils/format';

/** Admin hərəkət jurnalı: saytın tənzimləmələrini kim, nə vaxt, hansı bölmədə dəyişib (tarixçə cədvəlindən oxunur). */
export function AdminActivity() {
  useSeo('Hərəkət jurnalı (admin)', undefined, { noindex: true });
  const { data, loading, error, reload } = useAsync(() => (isConfigured ? listConfigHistory() : Promise.resolve([])), []);
  const [open, setOpen] = useState<string | null>(null);

  return (
    <>
      <PageHeader title="Hərəkət jurnalı" text="Görünüş və tənzimləmələrdə edilən dəyişikliklər: kim, nə vaxt, hansı bölməni dəyişib. Ən son 30 saxlama göstərilir." />
      {loading ? <ListSkeleton rows={4} /> : error ? <ErrorState message={error} onRetry={reload} /> : !data?.length ? (
        <EmptyState title="Jurnal boşdur" text="Tənzimləmələr ilk dəfə saxlanılandan sonra burada görünəcək." />
      ) : (
        <ol className="grid gap-3">
          {data.map((v, i) => (
            <li key={v.id}>
              <Card className="p-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="inline-flex items-center gap-1.5 font-semibold"><UserRound className="size-4 text-muted" aria-hidden />{v.author}</span>
                  <span className="inline-flex items-center gap-1.5 text-muted"><Clock className="size-4" aria-hidden />{formatDateTime(v.createdAt)}</span>
                  {i === 0 && <Badge tone="brand">Ən son</Badge>}
                </div>
                {v.note && <p className="mt-1 text-sm text-muted">{v.note}</p>}
                <p className="mt-2 flex flex-wrap gap-1.5">{v.changedKeys.map((k) => <Badge key={k}>{CONFIG_KEY_LABELS[k]}</Badge>)}</p>
                <button type="button" className="mt-2 text-sm font-semibold text-brand underline-offset-2 hover:underline" aria-expanded={open === v.id} onClick={() => setOpen(open === v.id ? null : v.id)}>
                  {open === v.id ? 'Gizlət' : 'Nələr dəyişib'}
                </button>
                {open === v.id && <div className="mt-2"><LoadedDiff deps={[v.id]} load={() => diffForVersion(v.id, data[i - 1]?.id ?? null)} /></div>}
              </Card>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
