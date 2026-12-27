import { useEffect, useState } from 'react';
import { Button, Card } from '@/components/ui';
import { supabase } from '@/lib/supabase';

interface Row { id: string | null; name: string; base_url: string; model: string; key_tail?: string; priority: number; enabled: boolean; task?: string }
const TASKS: Record<string, string> = { all: 'Hər iş', chat: 'Söhbət', explain: 'İzah', generate: 'Sual yaratma' };
const blank: Row = { id: null, name: '', base_url: 'https://api.groq.com/openai/v1/chat/completions', model: 'auto', priority: 1, enabled: true };
const field = 'w-full rounded-xl border border-line bg-surface p-2';

const hostOf = (url: string) => { try { return new URL(url.trim()).hostname.slice(0, 60); } catch { return 'API'; } };

export function AiProviders() {
  const [rows, setRows] = useState<Row[]>();
  const [edit, setEdit] = useState<Row>();
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const load = async () => {
    try {
      const { data, error: e } = await supabase.rpc('ai_providers_list');
      if (!e) setRows(data as Row[]);
    } catch { /* bölmə yalnız super adminə görünür */ }
  };
  useEffect(() => { void load(); }, []);
  if (!rows) return null;
  const call = async (fn: string, args: object) => {
    const { error: e } = await supabase.rpc(fn, args);
    setError(e ? 'Saxlanılmadı. Ünvan https:// ilə başlamalı, yeni ünvan üçün açar yenidən yazılmalıdır.' : '');
    if (!e) { setEdit(undefined); setKey(''); await load(); }
  };
  return (
    <Card className="grid gap-3 p-4">
      <h2 className="font-black">AI API-ləri</h2>
      <p className="text-sm text-muted">Kiçik növbə nömrəsi birinci işləyir. Limit bitəndə və ya xəta olanda növbəti API-yə keçilir.</p>
      {rows.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-2 text-sm">
          <span>{r.priority}. <b>{r.name}</b> · {r.model === 'auto' ? 'model avtomatik' : r.model} · {TASKS[r.task ?? 'all']} · ••••{r.key_tail}{r.enabled ? '' : ' · sönülü'}</span>
          <span className="flex gap-2">
            <Button variant="secondary" onClick={() => { setEdit(r); setKey(''); }}>Dəyiş</Button>
            <Button variant="danger" onClick={() => { if (window.confirm(`${r.name} silinsin?`)) void call('ai_provider_delete', { p_id: r.id }); }}>Sil</Button>
          </span>
        </div>
      ))}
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
            <Button onClick={() => void call('ai_provider_save', { p_id: edit.id, p_name: edit.name.trim() || hostOf(edit.base_url), p_url: edit.base_url.trim(), p_model: 'auto', p_key: key.trim(), p_priority: edit.priority, p_enabled: edit.enabled, p_task: edit.task ?? 'all' })}>Yadda saxla</Button>
            <Button variant="secondary" onClick={() => setEdit(undefined)}>Bağla</Button>
          </div>
        </div>
      ) : <Button variant="secondary" onClick={() => { setEdit(blank); setKey(''); }}>API əlavə et</Button>}
      {error && <p role="alert" className="text-sm">{error}</p>}
    </Card>
  );
}
