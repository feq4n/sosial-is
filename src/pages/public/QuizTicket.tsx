import MathText from '@/components/MathText';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Markdown } from '@/components/chat/Markdown';
import { Button, Card } from '@/components/ui';
import { sendQuizHelp } from '@/lib/chat';
import { dropCache, readCache, writeCache } from '@/lib/offline';
import { qkey, shuffle, type Question } from '@/lib/quiz';
import { record, type Stats } from '@/lib/quizStats';

interface Item { x: Question; text: string; open?: boolean; points?: number; note?: string }

/** AI cavabının "BAL: 7/10" sətrindən balı oxuyur. */
export const readPoints = (reply: string) => {
  const m = /BAL\W*(\d{1,2})\s*\/\s*10/i.exec(reply);
  return m && Number(m[1]) <= 10 ? Number(m[1]) : undefined;
};

/** 5 açıq sual, hər biri 10 bal: cəmi 50. AI və ya istifadəçinin özü yoxlayır. */
export function QuizTicket({ list, update, store }: { list: Question[]; update: (fn: (s: Stats) => Stats) => void; store: string }) {
  const { token } = useParams();
  const [saved] = useState(() => readCache<{ items: Item[]; i: number }>(store));
  const [items, setItems] = useState<Item[]>(() => saved?.items ?? shuffle(list).slice(0, 5).map((x) => ({ x, text: '' })));
  const [i, setI] = useState(saved?.i ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const item = items[i];
  useEffect(() => { if (item) writeCache(store, { items, i }); else dropCache(store); }, [store, items, i, item]);
  // Uzun AI rəyindən sonra növbəti sual ekranın yuxarısından başlasın (mötərizə vacibdir: scrollTo Promise qaytara bilər)
  useEffect(() => { document.getElementById('qz-focus')?.scrollTo?.(0, 0); }, [i]);
  const set = (patch: Partial<Item>) => setItems((all) => all.map((v, n) => (n === i ? { ...v, ...patch } : v)));

  if (!item) {
    const total = Math.round((items.reduce((sum, v) => sum + (v.points ?? 0), 0) / (items.length * 10)) * 50);
    return (
      <Card className="grid gap-3 p-5">
        <p className="text-center text-4xl font-black">Bal: {total} / 50</p>
        {items.map((v, n) => <p key={n} className="rounded-xl border border-line p-3 text-sm">{n + 1}. <MathText text={v.x.q} /> <b>{v.points} / 10</b></p>)}
      </Card>
    );
  }

  const check = async () => {
    setBusy(true);
    setError('');
    try {
      const { reply } = await sendQuizHelp({ kind: 'grade', id: qkey(item.x), answer: item.text.trim(), guest: token });
      set({ open: true, note: reply, points: readPoints(reply) });
    } catch (e) { setError(e instanceof Error ? e.message : 'AI cavab vermədi.'); }
    finally { setBusy(false); }
  };
  const next = () => {
    update((s) => record(s, qkey(item.x), item.points! >= 7));
    setError('');
    setI(i + 1);
  };
  return (
    <Card className="grid gap-3 p-4 sm:p-6">
      <p className="text-sm text-muted">{i + 1} / {items.length}</p>
      <h2 className="qz-q text-lg font-bold leading-snug"><MathText text={item.x.q} /></h2>
      <textarea aria-label="Sizin cavabınız" placeholder="Cavabınızı öz sözlərinizlə yazın" rows={8} maxLength={3000} className="rounded-xl border border-line bg-surface p-3" value={item.text} readOnly={busy || item.open} onChange={(e) => set({ text: e.target.value })} />
      {!item.open && (
        <div className="grid grid-cols-2 gap-2">
          <Button disabled={busy || item.text.trim().length < 10} onClick={() => void check()}>{busy ? 'AI yoxlayır…' : 'AI yoxlasın'}</Button>
          <Button variant="secondary" disabled={busy} onClick={() => set({ open: true })}>Özüm yoxlayım</Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {item.open && (
        <>
          {item.note && <div className="min-w-0 break-words rounded-xl border border-line p-3 text-sm"><Markdown text={item.note} /><p className="mt-2 text-muted">AI səhv edə bilər, balı dəyişə bilərsiniz.</p></div>}
          <p className="whitespace-pre-line rounded-xl border border-brand bg-brand-soft p-3"><MathText text={item.x.o[0] ?? ''} /></p>
          <label className="flex items-center gap-2 font-bold">
            Bal (10-dan)
            <select className="rounded-xl border border-line bg-surface p-2" value={item.points ?? ''} onChange={(e) => set({ points: Number(e.target.value) })}>
              <option value="" disabled>seçin</option>
              {Array.from({ length: 11 }, (_, n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <Button disabled={item.points === undefined} onClick={next}>{i + 1 === items.length ? 'Nəticəni göstər' : 'Növbəti'}</Button>
        </>
      )}
    </Card>
  );
}
