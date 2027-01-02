import MathText from '@/components/MathText';
import { QuizAnalysis } from '@/pages/admin/QuizAnalysis';
import { AiCacheList } from '@/pages/admin/AiCacheList';
import { QuizTrash } from '@/pages/admin/QuizTrash';
import { printQuiz } from '@/lib/quizPrint';
import { QuizReports } from '@/pages/admin/QuizReports';
import { GuestLink } from '@/components/admin/GuestLink';
import { useState } from 'react';
import { Button, Card, ConfirmDialog, ErrorState, ListSkeleton, PageHeader } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { useAsync } from '@/hooks/useAsync';
import { LEVELS, letterOf, realReady, type Question } from '@/lib/quiz';
import { bankStats, type BankStats } from '@/services/quizProgress';
import { ACCEPT, importQuiz, parseLines } from '@/lib/quizImport';
import { addBank, deleteBank, listBanks, updateBank, type Bank } from '@/services/quiz';
import { friendlyError } from '@/utils/errors';

const field = 'w-full rounded-xl border border-line bg-surface p-3';
const bad = (x: Question) => x.o.length < 1 || x.c < 0 || x.c >= x.o.length;
const toText = (x: Question) => [x.q, ...x.o.map((o, i) => (i === x.c ? `*${o}` : o))].join('\n');

/** Bir sualın redaktoru: 1-ci sətir sual, qalanları variantlar, düzgün olanın əvvəlində *. */
function Editor({ start, onSave, onCancel, onRemove }: { start: string; onSave: (x: Question) => void; onCancel: () => void; onRemove?: () => void }) {
  const [text, setText] = useState(start);
  const [first = '', ...rest] = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const value = { q: first, o: rest.map((l) => l.replace(/^\*\s*/, '')), c: rest.findIndex((l) => l.startsWith('*')) };
  const ok = !!first && !bad(value) && rest.filter((l) => l.startsWith('*')).length === 1;
  return (
    <div className="grid gap-2 rounded-xl border border-brand/50 p-3">
      <p className="text-sm text-muted">1-ci sətirdə sual, sonrakı hər sətirdə bir variant. Düzgün variantın əvvəlinə * qoyun.</p>
      <textarea autoFocus aria-label="Sual və variantlar" rows={7} className={field} value={text} onChange={(e) => setText(e.target.value)} />
      {first && (
        <div role="region" aria-label="Önbaxış" className="grid min-w-0 gap-1 rounded-xl bg-brand-soft p-3">
          <p className="font-bold"><MathText text={value.q} /></p>
          {value.o.map((o, i) => <p key={i} className={i === value.c ? 'font-bold text-brand' : undefined}>{letterOf(i)}) <MathText text={o} />{i === value.c ? ' ✓' : ''}</p>)}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={!ok} onClick={() => onSave(value)}>Yadda saxla</Button>
        <Button variant="secondary" onClick={onCancel}>Bağla</Button>
        {onRemove && <Button variant="danger" onClick={onRemove}>Sualı sil</Button>}
      </div>
    </div>
  );
}

export default function AdminQuizzes() {
  const banks = useAsync(listBanks);
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [draft, setDraft] = useState<Question[]>([]);
  const [editId, setEditId] = useState<string>();
  const [open, setOpen] = useState<number>();
  const [paste, setPaste] = useState('');
  const [find, setFind] = useState('');
  const [easy, setEasy] = useState('');
  const [medium, setMedium] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('bad');
  const [picked, setPicked] = useState<Set<Question>>(new Set());
  const [more, setMore] = useState(20);
  const [stats, setStats] = useState<{ bank: Bank; data: BankStats }>();
  const [doomed, setDoomed] = useState<Bank>();
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  };
  const load = (found: Question[]) => {
    if (!found.length) return toast.error('Sual tapılmadı. Format: "1. Sual", "A) variant".');
    setDraft(found); setOpen(undefined);
  };
  const reset = () => { setTitle(''); setDraft([]); setEditId(undefined); setOpen(undefined); setPaste(''); setFind(''); setFilter('bad'); setPicked(new Set()); setMore(20); };
  const nums = new Set(draft.map((x) => x.n));
  const last = Math.max(0, ...draft.map((x) => x.n ?? 0));
  const gaps = Array.from({ length: Math.min(last, 2000) }, (_, i) => i + 1).filter((n) => !nums.has(n));
  // Ya hamısı açıq (bir nümunə cavab), ya da hamısında ən azı 2 variant
  const mixedUp = draft.some((x) => x.o.length === 1) && draft.some((x) => x.o.length > 1);
  const problems = draft.filter(bad).length + (mixedUp ? 1 : 0);
  const term = find.trim().toLowerCase();
  const norm = (x: Question) => x.q.toLocaleLowerCase('az').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const seen = new Map<string, number>();
  for (const x of draft) seen.set(norm(x), (seen.get(norm(x)) ?? 0) + 1);
  const dupes = draft.filter((x) => seen.get(norm(x))! > 1).length;
  const fits = (x: Question) => (filter === 'bad' ? (term ? true : bad(x)) : filter === 'dupe' ? seen.get(norm(x))! > 1 : filter === 'all' ? true : (x.level ?? 0) === Number(filter));
  const matches = draft.map((x, i) => ({ x, i })).filter(({ x, i }) => open === i || (fits(x) && (!term || String(x.n) === term || x.q.toLowerCase().includes(term))));
  const shown = matches.slice(0, more);
  const chosen = draft.filter((x) => picked.has(x));
  const bulk = (next: Question[]) => { setDraft(next); setPicked(new Set()); setOpen(undefined); };
  const save = (i: number, v: Question) => {
    setDraft(i < draft.length ? draft.map((x, k) => (k === i ? { ...v, id: x.id, n: x.n, level: x.level } : x)) : [...draft, { ...v, n: gaps[0] ?? last + 1, level: draft[draft.length - 1]?.level }]);
    setOpen(undefined);
  };

  return (
    <>
      <PageHeader title="İmtahan testləri" text="Fayl seçin, yoxlayın, dərc edin." />
      <GuestLink section="tests" />
      <QuizReports />
      <QuizTrash />
      <AiCacheList />
      <Card className="grid gap-4 p-4">
        <label className="grid gap-1 font-bold">Fənnin adı
          <input className={`${field} font-normal`} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="grid cursor-pointer place-items-center gap-1 rounded-2xl border-2 border-dashed border-brand/50 bg-brand-soft px-4 py-8 text-center focus-within:ring-2 focus-within:ring-brand">
          <span className="font-bold">{busy ? 'Gözləyin…' : 'Fayl seçin'}</span>
          <span className="text-sm text-muted">Word, PDF, Excel, PowerPoint, TXT, CSV</span>
          <input type="file" accept={ACCEPT} className="sr-only" disabled={busy} onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void run(async () => load(await importQuiz(f)));
          }} />
        </label>
        <details>
          <summary className="min-h-11 cursor-pointer py-2 font-bold">Mətn yapışdırmaq</summary>
          <textarea className={field} rows={6} aria-label="Sualların mətni" placeholder={'1. Sual\n*A) düzgün\nB) səhv'} value={paste} onChange={(e) => setPaste(e.target.value)} />
          <Button variant="secondary" disabled={!paste.trim()} onClick={() => load(parseLines(paste.split('\n').map((text) => ({ text }))))}>Mətni oxu</Button>
        </details>

        {draft.length > 0 && (
          <>
            <div role="status" className="rounded-xl border border-line p-3">
              <p className="text-lg font-bold">{draft.length} sual</p>
              <p className="text-sm">{problems ? `${problems} sualı düzəltmək lazımdır (aşağıda).` : 'Oxunan sualların hamısı qaydasındadır.'}</p>
              {gaps.length > 0 && <p className="text-sm">Çatışmayan nömrələr: {gaps.slice(0, 30).join(', ')}</p>}
            </div>
            <div className="grid gap-2 rounded-xl border border-line p-3">
              <p className="font-bold">Səviyyələr: {([1, 2, 3] as const).map((l) => `${LEVELS[l]} ${draft.filter((x) => x.level === l).length}`).join(', ')}</p>
              {!realReady(draft) && <p className="text-sm">Real imtahan rejimi üçün ən azı 10 asan, 10 orta və 5 çətin sual lazımdır. Aşağıda nömrə ilə bölün.</p>}
              <input className={field} inputMode="numeric" aria-label="Asan sualların son nömrəsi" placeholder="Asan sualların son nömrəsi (məs. 105)" value={easy} onChange={(e) => setEasy(e.target.value)} />
              <input className={field} inputMode="numeric" aria-label="Orta sualların son nömrəsi" placeholder="Orta sualların son nömrəsi (məs. 175)" value={medium} onChange={(e) => setMedium(e.target.value)} />
              <Button variant="secondary" disabled={!(Number(easy) > 0 && Number(medium) > Number(easy))} onClick={() => setDraft(draft.map((x, i) => {
                const n = x.n ?? i + 1;
                return { ...x, level: n <= Number(easy) ? 1 : n <= Number(medium) ? 2 : 3 };
              }))}>Səviyyələri tətbiq et</Button>
            </div>
            <Button variant="secondary" onClick={() => setOpen(draft.length)}>Sual əlavə et (№ {gaps[0] ?? last + 1})</Button>
            {open === draft.length && <Editor start="" onSave={(v) => save(draft.length, v)} onCancel={() => setOpen(undefined)} />}
            <input className={field} aria-label="Sual axtar" placeholder="Nömrə və ya söz ilə sual axtar" value={find} onChange={(e) => setFind(e.target.value)} />
            <select className={field} aria-label="Sual filtri" value={filter} onChange={(e) => { setFilter(e.target.value); setMore(20); setPicked(new Set()); }}>
              <option value="bad">Problemli suallar ({problems})</option>
              <option value="all">Bütün suallar ({draft.length})</option>
              <option value="dupe">Təkrarlanan suallar ({dupes})</option>
              {([1, 2, 3] as const).map((l) => <option key={l} value={l}>{LEVELS[l]}</option>)}
              <option value="0">Səviyyəsiz</option>
            </select>
            {matches.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" onClick={() => setPicked(new Set(matches.map((m) => m.x)))}>Hamısını seç ({matches.length})</Button>
                {chosen.length > 0 && (
                  <>
                    {([1, 2, 3] as const).map((l) => <Button key={l} variant="secondary" onClick={() => bulk(draft.map((x) => (picked.has(x) ? { ...x, level: l } : x)))}>{LEVELS[l]} et</Button>)}
                    <Button variant="danger" onClick={() => { if (window.confirm(`${chosen.length} sual silinsin?`)) bulk(draft.filter((x) => !picked.has(x))); }}>Seçilənləri sil ({chosen.length})</Button>
                  </>
                )}
              </div>
            )}
            {shown.map(({ x, i }) => (open === i
              ? <Editor key={i} start={toText(x)} onSave={(v) => save(i, v)} onCancel={() => setOpen(undefined)} onRemove={() => { setDraft(draft.filter((_, k) => k !== i)); setOpen(undefined); }} />
              : (
                <div key={i} className="flex items-center gap-2">
                  <input type="checkbox" className="size-5 shrink-0" aria-label={`${x.n}-ci sualı seç`} checked={picked.has(x)}
                    onChange={() => { const next = new Set(picked); if (!next.delete(x)) next.add(x); setPicked(next); }} />
                  <button type="button" onClick={() => setOpen(i)} className={`flex-1 rounded-xl border p-3 text-left ${bad(x) ? 'border-danger bg-danger-soft' : 'border-line'}`}>{x.n}. <MathText text={x.q} /></button>
                </div>
              )))}
            {matches.length > more && <Button variant="secondary" onClick={() => setMore(more + 50)}>Daha çox göstər</Button>}
          </>
        )}
        <div className={`flex flex-wrap gap-2 rounded-xl bg-surface py-2 ${open === undefined ? 'sticky bottom-20 lg:bottom-2' : ''}`}>
          <Button disabled={busy || !title.trim() || !draft.length || problems > 0} onClick={() => void run(async () => {
            if (editId) await updateBank(editId, title, draft); else await addBank(title, draft);
            toast.success('Yadda saxlanıldı'); reset(); banks.reload();
          })}>{editId ? 'Dəyişiklikləri saxla' : 'Testi dərc et'}</Button>
          {(draft.length > 0 || editId) && <Button variant="secondary" onClick={reset}>Ləğv et</Button>}
        </div>
      </Card>
      <div className="mt-4 grid gap-2">
        {banks.loading ? <ListSkeleton rows={2} /> : banks.error ? <ErrorState message={banks.error} onRetry={banks.reload} /> : banks.data?.map((b) => (
          <Card key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <span className="break-words font-bold">{b.title} ({b.questions.length})</span>
            <span className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => void run(async () => setStats({ bank: b, data: await bankStats(b.id) }))}>Statistika</Button>
              <Button variant="secondary" onClick={() => printQuiz(b.title, b.questions, window.confirm('Düzgün cavablar işarələnsin?'))}>Çap / PDF</Button>
              <Button variant="secondary" onClick={() => {
                reset(); setEditId(b.id); setTitle(b.title); setDraft(b.questions.map((q, i) => ({ ...q, n: q.n ?? i + 1 }))); window.scrollTo(0, 0);
              }}>Redaktə et</Button>
              <Button variant="danger" onClick={() => setDoomed(b)}>Sil</Button>
            </span>
            {stats?.bank.id === b.id && (
              <div role="status" className="w-full text-sm">
                <p>{stats.data.students} tələbə · {stats.data.answers} cavab · {stats.data.answers ? Math.round((100 * stats.data.correct) / stats.data.answers) : 0}% düzgün</p>
                {stats.data.hardest.length > 0 && <p className="font-bold">Ən çox səhv edilən suallar:</p>}
                {stats.data.hardest.map((h) => <p key={h.id}><MathText text={b.questions.find((q) => q.id === h.id)?.q ?? 'Silinmiş sual'} /> ({h.wrong})</p>)}
                <QuizAnalysis bankId={b.id} questions={b.questions} />
              </div>
            )}
          </Card>
        ))}
      </div>
      <ConfirmDialog open={!!doomed} title="Test silinsin?" text={doomed?.title ?? ''} loading={busy} onClose={() => setDoomed(undefined)}
        onConfirm={() => void run(async () => { await deleteBank(doomed!.id); setDoomed(undefined); banks.reload(); })} />
    </>
  );
}
