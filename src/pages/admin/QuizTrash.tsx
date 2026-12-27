import { useEffect, useState } from 'react';
import { Button, Card } from '@/components/ui';
import { supabase } from '@/lib/supabase';

interface Row { id: string; bank: { title: string } }

export function QuizTrash() {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    void (async () => {
      try {
        const { data } = await supabase.from('quiz_trash').select('id, bank').order('deleted_at', { ascending: false }).limit(10);
        setRows((data as Row[] | null) ?? []);
      } catch { /* bölmə gizli qalır */ }
    })();
  }, []);
  const restore = async (id: string) => {
    const { error } = await supabase.rpc('quiz_restore', { p_id: id });
    if (error) window.alert('Qaytarılmadı.');
    else window.location.reload();
  };
  if (!rows.length) return null;
  return (
    <Card className="mt-3 grid gap-2 p-4">
      <h2 className="font-black">Silinmiş testlər</h2>
      {rows.map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-2 text-sm">
          <span>{r.bank.title}</span><Button variant="secondary" onClick={() => void restore(r.id)}>Geri qaytar</Button>
        </div>
      ))}
    </Card>
  );
}
