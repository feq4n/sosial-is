import MathText from '@/components/MathText';
import { useState } from 'react';
import { Button, ErrorState, ListSkeleton, cx } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { FLAGS, MIN_RANKED, MIN_STUDENTS, analyse } from '@/lib/itemAnalysis';
import { letterOf, type Question } from '@/lib/quiz';
import { itemAnalysis } from '@/services/quizProgress';

function Report({ bankId, questions }: { bankId: string; questions: Question[] }) {
  const rows = useAsync(() => itemAnalysis(bankId), [bankId]);
  const [all, setAll] = useState(false);
  const [more, setMore] = useState(20);
  if (rows.loading) return <ListSkeleton rows={2} />;
  if (rows.error) return <ErrorState message="Sual analizi açılmadı." onRetry={rows.reload} />;
  const items = analyse(questions, rows.data ?? []);
  if (!items.length) return <p className="text-muted">Hələ məlumat yoxdur. Tələbələr sual cavablandırdıqca burada görünəcək.</p>;
  const flagged = items.filter((x) => x.flags.length);
  const shown = all ? items : flagged;
  return (
    <div className="grid gap-2">
      <p className="text-muted">Hər tələbənin ilk cavabı sayılır. Nəticə {MIN_STUDENTS} tələbədən, güclü və zəif müqayisəsi {MIN_RANKED} tələbədən sonra verilir.</p>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" className="size-5" checked={all} onChange={(e) => { setAll(e.target.checked); setMore(20); }} />
        Bütün suallar ({items.length})
      </label>
      {!shown.length && <p>Yoxlanmalı sual tapılmadı.</p>}
      {shown.slice(0, more).map((x) => (
        <details key={x.question.id ?? x.question.q} className="min-w-0 rounded-xl border border-line p-3">
          <summary className="min-h-11 cursor-pointer break-words">
            <span className="font-bold">{x.question.n ? `${x.question.n}. ` : ''}<MathText text={x.question.q} /></span>
            <span className="block text-muted">{x.percent}% düz, {x.students} tələbə</span>
            {x.flags.map((f) => <span key={f} className="block font-bold text-danger">{FLAGS[f]}</span>)}
          </summary>
          <ul className="mt-2 grid gap-2">
            {x.options.map((o, i) => (
              <li key={i} className={cx('grid gap-1', o.right && 'font-bold text-brand')}>
                <span className="break-words">{letterOf(i)}) <MathText text={o.text} />{o.right ? ' ✓' : ''}: {o.percent}% ({o.count})</span>
                <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-line"><span className="block h-full bg-brand" style={{ width: `${o.percent}%` }} /></span>
              </li>
            ))}
          </ul>
          {x.gap !== undefined && <p className="mt-2 text-muted">Güclü və zəif qrup arasında fərq: {Math.round(x.gap * 100)} faiz bəndi</p>}
        </details>
      ))}
      {shown.length > more && <Button variant="secondary" onClick={() => setMore(more + 50)}>Daha çox göstər</Button>}
    </div>
  );
}

export function QuizAnalysis(props: { bankId: string; questions: Question[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2 grid gap-2">
      <Button variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>Sual analizi</Button>
      {open && <Report {...props} />}
    </div>
  );
}
