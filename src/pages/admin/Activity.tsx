import { useMemo, useState } from 'react';
import { Clock, UserRound } from 'lucide-react';
import { Badge, Card, EmptyState, ErrorState, ListSkeleton, PageHeader, SelectField } from '@/components/ui';
import { CompareVersions } from '@/components/admin/CompareVersions';
import { LoadedDiff } from '@/components/admin/DiffList';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { CONFIG_KEY_LABELS } from '@/lib/siteConfig';
import { isConfigured } from '@/lib/supabase';
import { diffForVersion, listAuditLog, listConfigHistory, type AuditAction } from '@/services/siteConfig';
import { formatDateTime } from '@/utils/format';

const TABS = [{ id: 'settings', label: 'Sayt tənzimləmələri' }, { id: 'content', label: 'Məzmun əməliyyatları' }] as const;
type TabId = (typeof TABS)[number]['id'];

const ACTION: Record<AuditAction, { label: string; tone: 'success' | 'brand' | 'danger' | 'warn' }> = {
  create: { label: 'Yaradıldı', tone: 'success' }, update: { label: 'Dəyişdirildi', tone: 'brand' }, delete: { label: 'Silindi', tone: 'danger' }, role: { label: 'Rol dəyişdi', tone: 'warn' },
};

function SettingsLog() {
  const { data, loading, error, reload } = useAsync(() => (isConfigured ? listConfigHistory() : Promise.resolve([])), []);
  const [open, setOpen] = useState<string | null>(null);
  if (loading) return <ListSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data?.length) return <EmptyState title="Jurnal boşdur" text="Tənzimləmələr ilk dəfə saxlanılandan sonra burada görünəcək." />;
  return (
    <>
      <CompareVersions versions={data} />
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
    </>
  );
}

function ContentLog() {
  const { data, loading, error, reload } = useAsync(() => (isConfigured ? listAuditLog() : Promise.resolve([])), []);
  const [entity, setEntity] = useState('');
  const entities = useMemo(() => [...new Set((data ?? []).map((e) => e.entity))].sort((a, b) => a.localeCompare(b, 'az')), [data]);
  const shown = useMemo(() => (data ?? []).filter((e) => !entity || e.entity === entity), [data, entity]);
  if (loading) return <ListSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data?.length) return <EmptyState title="Jurnal boşdur" text="Elan, material, tədbir, form, əməkdaş, ixtisas, əlavə səhifə və rol dəyişiklikləri burada görünəcək." />;
  return (
    <>
      <div className="mb-4 max-w-xs">
        <SelectField label="Növ" value={entity} onChange={(e) => setEntity(e.target.value)}>
          <option value="">Hamısı</option>
          {entities.map((x) => <option key={x} value={x}>{x}</option>)}
        </SelectField>
      </div>
      <ol className="grid gap-2">
        {shown.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-surface p-3 text-sm">
            <Badge tone={ACTION[e.action].tone}>{ACTION[e.action].label}</Badge>
            <span className="font-semibold">{e.entity}</span>
            <span className="min-w-0 flex-1 break-words text-muted">{e.summary}</span>
            <span className="inline-flex items-center gap-1.5"><UserRound className="size-4 text-muted" aria-hidden />{e.author}</span>
            <span className="inline-flex items-center gap-1.5 text-muted"><Clock className="size-4" aria-hidden />{formatDateTime(e.createdAt)}</span>
          </li>
        ))}
      </ol>
      {data.length >= 200 && <p className="mt-3 text-xs text-muted">Ən son 200 əməliyyat göstərilir.</p>}
    </>
  );
}

/** Admin hərəkət jurnalı: sayt tənzimləmələri (tarixçə cədvəlindən) və məzmun əməliyyatları (bazadakı tətiklərlə yazılan jurnal). */
export function AdminActivity() {
  useSeo('Hərəkət jurnalı (admin)', undefined, { noindex: true });
  const [tab, setTab] = useState<TabId>('settings');
  return (
    <>
      <PageHeader title="Hərəkət jurnalı" text="Kim, nə vaxt, nəyi dəyişib: sayt tənzimləmələri və məzmun əməliyyatları (elan, material, tədbir, form, əməkdaş, ixtisas, əlavə səhifə, rol)." />
      <div role="tablist" aria-label="Jurnal bölmələri" className="mb-6 flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`atab-${t.id}`} aria-selected={tab === t.id} aria-controls={`apanel-${t.id}`} onClick={() => setTab(t.id)}
            className={`-mb-px min-h-11 border-b-2 px-4 text-sm font-semibold transition ${tab === t.id ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink'}`}>{t.label}</button>
        ))}
      </div>
      <div role="tabpanel" id={`apanel-${tab}`} aria-labelledby={`atab-${tab}`}>
        {tab === 'settings' ? <SettingsLog /> : <ContentLog />}
      </div>
    </>
  );
}
