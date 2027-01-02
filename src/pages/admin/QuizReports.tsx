import MathText from '@/components/MathText';
import { useEffect, useState } from 'react';
import { Button, Card } from '@/components/ui';
import { supabase } from '@/lib/supabase';

interface Report { id: string; question: string; note: string }

export function QuizReports() {
  const [rows, setRows] = useState<Report[]>([]);
  useEffect(() => {
    void (async () => {
      try {
        const { data } = await supabase.from('quiz_reports').select('id, question, note').order('created_at', { ascending: false }).limit(50);
        setRows((data as Report[] | null) ?? []);
      } catch { /* bölmə gizli qalır */ }
    })();
  }, []);
  const done = async (id: string) => {
    const { error } = await supabase.from('quiz_reports').delete().eq('id', id);
    if (!error) setRows((r) => r.filter((x) => x.id !== id));
  };
  if (!rows.length) return null;
  return (
    <Card className="mb-3 grid gap-2 p-4">
      <h2 className="font-black">Səhv bildirişləri ({rows.length})</h2>
      <p className="text-sm text-muted">Sualı bankın redaktorunda axtarışla tapıb düzəldin.</p>
      {rows.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-2 text-sm">
          <span className="min-w-0 flex-1"><MathText text={r.question} />{r.note && <em className="block text-muted">{r.note}</em>}</span>
          <Button variant="secondary" onClick={() => void done(r.id)}>Həll edildi</Button>
        </div>
      ))}
    </Card>
  );
}
