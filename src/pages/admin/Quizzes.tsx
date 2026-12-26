import { useState } from 'react';
import { Button, Card, ConfirmDialog, ErrorState, ListSkeleton, PageHeader } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { useAsync } from '@/hooks/useAsync';
import type { Question } from '@/lib/quiz';
import { ACCEPT, importQuiz, parseLines } from '@/lib/quizImport';
import { addBank, deleteBank, listBanks, type Bank } from '@/services/quiz';
import { friendlyError } from '@/utils/errors';

export default function AdminQuizzes() {
  const banks = useAsync(listBanks);
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [draft, setDraft] = useState<Question[]>([]);
  const [busy, setBusy] = useState(false);
  const [doomed, setDoomed] = useState<Bank>();
  const missing = draft.map((q, i) => ({ q, i })).filter((x) => x.q.c < 0);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="İmtahan testləri" text="Hər fənn üçün ayrıca Word faylı yükləyin. Düzgün variant qırmızı və ya * ilə işarələnib; işarəsizləri aşağıda özünüz seçin." />
      <Card className="grid gap-3 p-4">
        <input className="rounded-xl border border-line bg-surface p-3" placeholder="Fənnin adı" aria-label="Fənnin adı" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        <input type="file" accept={ACCEPT} aria-label="Test faylı" onChange={(e) => {
          const f = e.target.files?.[0];
          setDraft([]);
          if (f) void run(async () => {
            const found = await importQuiz(f);
            if (!found.length) toast.error('Sual tapılmadı. Format: "1. Sual", "A) variant".');
            setDraft(found);
          });
        }} />
        <textarea className="min-h-24 rounded-xl border border-line bg-surface p-3" aria-label="Sualların mətni" placeholder={'və ya mətni yapışdırın:\n1. Sual\n*A) düzgün\nB) səhv'}
          onChange={(e) => setDraft(parseLines(e.target.value.split('\n').map((text) => ({ text }))))} />
        {draft.length > 0 && <p className="text-sm">{draft.length} sual oxundu, {missing.length} sualda cavab seçilməyib.</p>}
        {missing.slice(0, 10).map(({ q, i }) => (
          <label key={i} className="grid gap-1 text-sm">
            <span>{q.q}</span>
            <select className="min-h-11 w-full rounded-xl border border-line bg-surface p-2" value={-1}
              onChange={(e) => setDraft(draft.map((x, n) => (n === i ? { ...x, c: Number(e.target.value) } : x)))}>
              <option value={-1}>Düzgün cavabı seçin</option>
              {q.o.map((o, n) => <option key={n} value={n}>{o}</option>)}
            </select>
          </label>
        ))}
        <Button disabled={busy || !title.trim() || !draft.length || missing.length > 0} onClick={() => void run(async () => {
          await addBank(title, draft); setTitle(''); setDraft([]); banks.reload();
        })}>Testi dərc et</Button>
      </Card>
      <div className="mt-4 grid gap-2">
        {banks.loading ? <ListSkeleton rows={2} /> : banks.error ? <ErrorState message={banks.error} onRetry={banks.reload} /> : banks.data?.map((b) => (
          <Card key={b.id} className="flex items-center justify-between gap-3 p-4">
            <span className="break-words font-bold">{b.title} ({b.questions.length})</span>
            <Button variant="danger" onClick={() => setDoomed(b)}>Sil</Button>
          </Card>
        ))}
      </div>
      <ConfirmDialog open={!!doomed} title="Test silinsin?" text={doomed?.title ?? ''} loading={busy} onClose={() => setDoomed(undefined)}
        onConfirm={() => void run(async () => { await deleteBank(doomed!.id); setDoomed(undefined); banks.reload(); })} />
    </>
  );
}
