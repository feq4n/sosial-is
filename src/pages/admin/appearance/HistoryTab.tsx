import { useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { Badge, Button, ConfirmDialog, EmptyState, ErrorBanner, ErrorState, ListSkeleton } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { CONFIG_KEY_LABELS, type ConfigKey } from '@/lib/siteConfig';
import { isConfigured } from '@/lib/supabase';
import { LoadedDiff } from '@/components/admin/DiffList';
import { RestoreChooser } from '@/components/admin/RestoreChooser';
import { diffForVersion, diffRestore, listConfigHistory, type ConfigVersion } from '@/services/siteConfig';
import { friendlyError } from '@/utils/errors';
import { formatDateTime } from '@/utils/format';
import { Panel } from './shared';

/** Hər saxlamadan əvvəlki versiya burada qalır (son 30). Bir klikləmə ilə həmin versiyaya qayıdılır; hazırkı vəziyyət də tarixçəyə düşür. */
export function HistoryTab({ dirty, restore }: { dirty: boolean; restore: (v: ConfigVersion, keys?: ConfigKey[]) => Promise<void> }) {
  const { data, loading, error, reload } = useAsync(() => (isConfigured ? listConfigHistory() : Promise.resolve([])), []);
  const [target, setTarget] = useState<ConfigVersion | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [keys, setKeys] = useState<ConfigKey[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const doRestore = async () => {
    if (!target) return;
    setBusy(true); setErr('');
    try { await restore(target, keys.length === total ? undefined : keys); setTarget(null); reload(); }
    catch (e) { setErr(friendlyError(e)); setTarget(null); } finally { setBusy(false); }
  };

  return (
    <Panel title="Dəyişiklik tarixçəsi" text="Hər “Yadda saxla”dan əvvəlki versiya saxlanılır (ən son 30). Səhv olanda həmin versiyaya bir kliklə qayıdın: bu həm də “Sıfırla”dan sonra köhnə vəziyyəti qaytarır.">
      {dirty && <p role="status" className="rounded-xl border border-warn-line bg-warn-soft p-3 text-sm font-semibold text-warn">Saxlanılmamış dəyişikliklər var. Geri qayıtmaq üçün əvvəl onları saxlayın və ya “Ləğv et” edin.</p>}
      {err && <ErrorBanner>{err}</ErrorBanner>}
      {loading ? <ListSkeleton rows={4} /> : error ? <ErrorState message={error} onRetry={reload} /> : !data?.length ? (
        <EmptyState title="Tarixçə boşdur" text="İlk dəfə saxladıqdan sonra köhnə versiya burada görünəcək." />
      ) : (
        <ul className="grid gap-2">
          {data.map((v, i) => (
            <li key={v.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface-2/50 p-3">
              <History className="size-4 shrink-0 text-muted" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{formatDateTime(v.createdAt)}{i === 0 && <Badge className="ml-2" tone="brand">Ən son</Badge>}</p>
                <p className="text-xs text-muted">{v.author}</p>
                {v.note && <p className="text-sm text-muted">{v.note}</p>}
                <p className="mt-1 flex flex-wrap gap-1.5">{v.changedKeys.map((k) => <Badge key={k}>{CONFIG_KEY_LABELS[k]}</Badge>)}</p>
                <button type="button" className="mt-2 text-sm font-semibold text-brand underline-offset-2 hover:underline" aria-expanded={open === v.id} onClick={() => setOpen(open === v.id ? null : v.id)}>
                  {open === v.id ? 'Gizlət' : 'Nələr dəyişib'}
                </button>
                {open === v.id && <div className="mt-2"><LoadedDiff deps={[v.id]} load={() => diffForVersion(v.id, data[i - 1]?.id ?? null)} /></div>}
              </div>
              <Button variant="secondary" size="sm" disabled={dirty} onClick={() => { setKeys([]); setTotal(0); setTarget(v); }} aria-label={`${formatDateTime(v.createdAt)} tarixli versiyaya qayıt`}><RotateCcw className="size-4" aria-hidden />Bu versiyaya qayıt</Button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">Hər versiya saxlamadan əvvəlki vəziyyəti göstərir: yəni “14:05” sətri saat 14:05-də edilən dəyişikliklərdən əvvəlki saytı qaytarır.</p>
      <ConfirmDialog open={!!target} title="Bu versiyaya qayıdılsın?" text={`${target ? formatDateTime(target.createdAt) : ''} tarixindən əvvəlki tənzimləmələr saytda dərhal tətbiq olunacaq. Hazırkı vəziyyət tarixçədə qalır, istəsəniz yenə geri qayıda bilərsiniz.`}
        confirmLabel={total && keys.length !== total ? "Seçilənləri qaytar" : "Qayıt"} confirmDisabled={total === 0 || keys.length === 0} loading={busy} onClose={() => { setTarget(null); setKeys([]); setTotal(0); }} onConfirm={() => void doRestore()}>
        {target && <RestoreChooser deps={[target.id]} load={() => diffRestore(target.id)} selected={keys} onSelect={(k, n) => { setKeys(k); setTotal(n); }} />}
      </ConfirmDialog>
    </Panel>
  );
}
