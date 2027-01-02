import MathText from '@/components/MathText';
import { useEffect, useState } from 'react';
import { Button, Card } from '@/components/ui';
import { supabase } from '@/lib/supabase';

interface Row { key: string; question: string; response: { reply: string } }

export function AiCacheList() {
  const [rows, setRows] = useState<Row[]>([]);
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      void supabase.from('ai_cache').select('key, question, response').ilike('question', `%${term.trim()}%`)
        .order('created_at', { ascending: false }).limit(20).then(({ data }) => setRows((data as Row[] | null) ?? []));
    }, 300);
    return () => clearTimeout(t);
  }, [open, term]);
  const remove = async (key: string) => {
    const { error } = await supabase.from('ai_cache').delete().eq('key', key);
    if (!error) setRows((r) => r.filter((x) => x.key !== key));
  };
  if (!open) return <Button variant="secondary" className="mb-3" onClick={() => setOpen(true)}>Yaddaşdakı AI izahları</Button>;
  return (
    <Card className="mb-3 grid gap-2 p-4 text-sm">
      <input aria-label="İzah axtar" placeholder="Sualın mətni ilə axtar" className="rounded-xl border border-line bg-surface p-2" value={term} onChange={(e) => setTerm(e.target.value)} />
      {rows.map((r) => (
        <details key={r.key} className="rounded-xl border border-line p-2">
          <summary><MathText text={r.question || r.response.reply.slice(0, 80)} /></summary>
          <p className="my-2 whitespace-pre-wrap">{r.response.reply}</p>
          <Button variant="danger" onClick={() => { if (window.confirm('Bu yadda saxlanmış AI cavabı silinsin?')) void remove(r.key); }}>Sil</Button>
        </details>
      ))}
      {!rows.length && <p className="text-muted">İzah tapılmadı.</p>}
    </Card>
  );
}
