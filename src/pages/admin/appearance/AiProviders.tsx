import { useCallback, useEffect, useState } from 'react';
import { Button, Card, cx } from '@/components/ui';
import { STATES, coolingLeft, stateOf, type Stat, type State } from '@/lib/aiStatus';
import { activateProvider, probeProvider, saveProvider } from '@/lib/chat';
import { supabase } from '@/lib/supabase';

interface Row { id: string | null; name: string; base_url: string; model: string; key_tail?: string; priority: number; enabled: boolean; task?: string }
const TASKS: Record<string, string> = { all: 'Hər iş', chat: 'Söhbət', explain: 'İzah', generate: 'Sual yaratma' };
const blank: Row = { id: null, name: '', base_url: 'https://api.groq.com/openai/v1/chat/completions', model: 'auto', priority: 1, enabled: true };
const field = 'w-full rounded-xl border border-line bg-surface p-2';
const TONES: Record<State, string> = {
  active: 'bg-emerald-500/15 text-emerald-600', idle: 'bg-sky-500/15 text-sky-600', cooling: 'bg-amber-500/15 text-amber-600',
  error: 'bg-red-500/15 text-red-600', key: 'bg-red-500/15 text-red-600', off: 'border border-line text-muted',
};
const hostOf = (url: string) => { try { return new URL(url.trim()).hostname.slice(0, 60); } catch { return 'API'; } };
const clock = (iso: string) => new Date(iso).toLocaleString('az-AZ', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const bakuDay = (now: number) => new Date(now + 4 * 3600_000).toISOString().slice(0, 10);

export function AiProviders() {
  const [rows, setRows] = useState<Row[]>();
  const [stats, setStats] = useState<Stat[] | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [edit, setEdit] = useState<Row>();
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [testing, setTesting] = useState('');
  const load = useCallback(async () => {
    try {
      const { data, error: e } = await supabase.rpc('ai_providers_list');
      if (!e) setRows(data as Row[]);
      const status = await supabase.rpc('ai_provider_status');
      setStats(status.error ? null : (status.data as Stat[]));
    } catch { setStats(null); }
  }, []);
  useEffect(() => {
    void load();
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const refresh = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 15_000);
    return () => { clearInterval(tick); clearInterval(refresh); };
  }, [load]);
  if (!rows) return null;
  const call = async (fn: string, args: object, message = 'Əməliyyat alınmadı.') => {
    const { error: e } = await supabase.rpc(fn, args);
    setError(e ? message : '');
    if (!e) { setEdit(undefined); setKey(''); await load(); }
  };
  const test = async (id: string) => {
    setTesting(id); setError('');
    try { await probeProvider(id); } catch (e) { setError(e instanceof Error ? e.message : 'Yoxlama alınmadı.'); }
    finally { setNow(Date.now()); await load(); setTesting(''); }
  };
  const verified = async (id: string, action: () => Promise<void>) => {
    setTesting(id); setError('');
    try { await action(); setEdit(undefined); setKey(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Yoxlama alınmadı.'); }
    finally { setNow(Date.now()); await load(); setTesting(''); }
  };
  const byId = new Map((stats ?? []).map((s) => [s.id, s]));
  const env = byId.get('env');
  const list = [
    ...rows.map((r) => ({ id: r.id!, row: r as Row | undefined, name: r.name, enabled: r.enabled, stat: byId.get(r.id!) })),
    ...(env ? [{ id: 'env', row: undefined, name: 'Vercel açarı (ehtiyat)', enabled: true, stat: env }] : []),
  ].map((x) => ({ ...x, state: stateOf(x.enabled, x.stat, now) }));
  return (
    <Card className="grid gap-3 p-4">
      <h2 className="font-black">AI API-ləri</h2>
      <p className="text-sm text-muted">Kiçik növbə nömrəsi birinci işləyir. Limit bitəndə və ya xəta olanda növbəti API-yə keçilir.</p>
      {stats ? (
        <dl className="grid grid-cols-3 gap-2 text-center">
          {(Object.keys(STATES) as State[]).map((s) => (
            <div key={s} className={cx('rounded-xl p-2', TONES[s])}>
              <dd className="text-xl font-black">{list.filter((x) => x.state === s).length}</dd>
              <dt className="text-xs">{STATES[s]}</dt>
            </div>
          ))}
        </dl>
      ) : <p className="text-sm text-muted">Vəziyyət məlumatı yoxdur. Son migrasiyanı işə salın.</p>}
      {list.map(({ id, row, name, stat, state }) => {
        const left = coolingLeft(stat, now);
        const today = stat && stat.day === bakuDay(now);
        return (
          <div key={id} className="grid gap-2 rounded-xl border border-line p-3 text-sm">
            <div className="flex items-start justify-between gap-2">
              <b className="min-w-0 break-words">{row ? `${row.priority}. ` : ''}{name}</b>
              {stats && <span className={cx('shrink-0 rounded-full px-3 py-1 text-xs font-bold', TONES[state])}>{STATES[state]}{state === 'cooling' ? ` ${left} san` : ''}</span>}
            </div>
            <p className="break-words text-muted">
              {stat?.model || (row && row.model !== 'auto' ? row.model : 'model avtomatik')}
              {row && `, ${TASKS[row.task ?? 'all']}, açar ••••${row.key_tail}`}
            </p>
            {stat && (
              <p className="text-muted">
                Bu gün: {today ? stat.ok_today : 0} uğurlu, {today ? stat.errors_today : 0} xəta.
                {stat.last_ok_at && ` Son uğurlu: ${clock(stat.last_ok_at)}.`}
                {!!stat.last_status && stat.last_status >= 400 && ` Son xəta kodu: ${stat.last_status}.`}
                {stat.remaining_requests !== null && ` Qalan sorğu: ${stat.remaining_requests}.`}
                {stat.remaining_tokens !== null && ` Qalan token: ${stat.remaining_tokens}.`}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={!!testing} onClick={() => void test(id)}>{testing === id ? 'Yoxlanır…' : 'Yoxla'}</Button>
              {stats && (left > 0 || state === 'key') && <Button variant="secondary" onClick={() => void call('ai_provider_reset', { p_id: id })}>Sıfırla</Button>}
              {row && (
                <>
                  <Button variant="secondary" disabled={!!testing} onClick={() => void (row.enabled ? call('ai_provider_toggle', { p_id: id, p_enabled: false }) : verified(id, () => activateProvider(id)))}>{row.enabled ? 'Söndür' : 'Aktiv et'}</Button>
                  <Button variant="secondary" onClick={() => { setEdit(row); setKey(''); }}>Dəyiş</Button>
                  <Button variant="danger" onClick={() => { if (window.confirm(`${row.name} silinsin?`)) void call('ai_provider_delete', { p_id: id }); }}>Sil</Button>
                </>
              )}
            </div>
          </div>
        );
      })}
      {edit ? (
        <div className="grid gap-2">
          {([['name', 'Ad (istəyə bağlı)'], ['base_url', 'API ünvanı (chat/completions)']] as const).map(([k, label]) => (
            <label key={k} className="grid gap-1 text-sm">{label}<input className={field} value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></label>
          ))}
          <label className="grid gap-1 text-sm">API açarı{edit.id && ' (dəyişmirsə boş saxlayın)'}<input type="password" autoComplete="off" className={field} value={key} onChange={(e) => setKey(e.target.value)} /></label>
          <label className="grid gap-1 text-sm">Hansı iş üçün
            <select className={field} value={edit.task ?? 'all'} onChange={(e) => setEdit({ ...edit, task: e.target.value })}>
              {Object.entries(TASKS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Növbə<input type="number" className={field} value={edit.priority} onChange={(e) => setEdit({ ...edit, priority: Number(e.target.value) })} /></label>
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={edit.enabled} onChange={(e) => setEdit({ ...edit, enabled: e.target.checked })} />Aktiv</label>
          <div className="flex gap-2">
            <Button disabled={!!testing} onClick={() => void verified('save', () => saveProvider({ id: edit.id, name: edit.name.trim() || hostOf(edit.base_url), url: edit.base_url.trim(), key: key.trim(), priority: edit.priority, enabled: edit.enabled, task: edit.task ?? 'all' }))}>{testing === 'save' ? 'Yoxlanır…' : 'Yoxla və yadda saxla'}</Button>
            <Button variant="secondary" onClick={() => setEdit(undefined)}>Bağla</Button>
          </div>
        </div>
      ) : <Button variant="secondary" onClick={() => { setEdit(blank); setKey(''); }}>API əlavə et</Button>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </Card>
  );
}
