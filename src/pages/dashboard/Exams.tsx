import { useState } from 'react';
import { Check, Clock, NotebookPen, UserCheck } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { StudentPicker } from '@/components/StudentPicker';
import { friendlyError } from '@/utils/errors';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { useAuth } from '@/context/AuthContext';
import { OfflineStatus } from '@/components/OfflineStatus';
import { withCache } from '@/lib/offline';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, ListSkeleton, PageHeader, cx } from '@/components/ui';
import { countdownLabel, dayLabel, todayIso, weekdayLabel } from '@/lib/schedule';
import { confirmExamStudent, getMyExams, linkMyExamStudent, resetExamStudent, searchExamStudents, type ExamItem, type MyExams } from '@/services/exams';

export function ExamCard({ item, today }: { item: ExamItem; today: string }) {
  const past = !!item.date && item.date < today;
  const left = item.date ? countdownLabel(item.date, today) : null;
  return (
    <Card className={cx('p-4 sm:p-5', item.date === today && 'border-brand/60 ring-1 ring-brand/30', past && 'opacity-70')}>
      <h3 className="break-words font-bold leading-snug">{item.subject}</h3>
      <p className="mt-1 text-sm text-muted">{item.date ? `${dayLabel(item.date)}, ${weekdayLabel(item.date)}` : 'Tarix hələ təyin olunmayıb'}</p>
      {item.start && item.end && <p className="mt-1 flex items-center gap-1 text-sm font-semibold"><Clock className="size-3.5" aria-hidden />{item.start}–{item.end}</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {left && <Badge tone="brand">{left}</Badge>}
        {past && <Badge>Keçib</Badge>}
        {item.format && <Badge>{item.format}</Badge>}
        {item.place && <Badge tone="accent">{item.place}</Badge>}
      </div>
    </Card>
  );
}

function Content({ data, reload }: { data: MyExams; reload: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [notMe, setNotMe] = useState(false);
  const today = todayIso();

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    try { await action(); } catch (e) { toast.error(friendlyError(e)); }
    finally { setBusy(false); setNotMe(false); reload(); }
  }

  if (data.state === 'choose') {
    return <StudentPicker groups={data.groups ?? []} defaults={{ group: data.defaults?.group ?? undefined, query: data.defaults?.query ?? undefined }}
      search={searchExamStudents} link={linkMyExamStudent} onDone={reload} />;
  }
  if (!data.student) return <EmptyState title="Sizin üçün imtahan tapılmadı" text="Səhv olduğunu düşünürsünüzsə, şöbəyə müraciət edin." />;
  const upcoming = data.items.filter((i) => !i.date || i.date >= today);
  const past = data.items.filter((i) => !!i.date && i.date < today);
  return (
    <div className="grid gap-3">
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"><UserCheck className="size-5" aria-hidden /></span>
        <div className="min-w-0 flex-1 basis-[12rem]">
          <p className="break-words font-bold leading-snug">{data.student.name}</p>
          <p className="text-sm text-muted">{data.student.group}</p>
        </div>
        {data.confirmed === false && (
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Button size="sm" loading={busy} onClick={() => void run(confirmExamStudent)}><Check className="size-4" aria-hidden />Bu mənəm</Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => setNotMe(true)}>Bu mən deyiləm</Button>
          </div>
        )}
      </Card>
      {data.confirmed === false ? (
        <p role="note" className="rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm text-muted">İmtahan vaxtlarınızı görmək üçün yuxarıda <strong className="text-ink">«Bu mənəm»</strong> düyməsinə basın. Təsdiqdən sonra seçimi yalnız admin dəyişə bilər.</p>
      ) : (
        <>
          {upcoming.length ? upcoming.map((i, n) => <ExamCard key={n} item={i} today={today} />) : <EmptyState title="Qarşıda imtahan yoxdur" />}
          {past.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-sm font-bold">Keçmiş imtahanlar ({past.length})</summary>
              <div className="mt-3 grid gap-3">{past.map((i, n) => <ExamCard key={n} item={i} today={today} />)}</div>
            </details>
          )}
        </>
      )}
      <ConfirmDialog open={notMe} title="Bu siz deyilsiniz?" confirmLabel="Bəli, başqa tələbəni seçəcəyəm" loading={busy} onClose={() => setNotMe(false)} onConfirm={() => void run(resetExamStudent)}
        text="Cari seçim silinəcək və özünüzü yenidən tapa biləcəksiniz." />
    </div>
  );
}

export default function Exams() {
  useSeo('İmtahan cədvəli', undefined, { noindex: true });
  const { user } = useAuth();
  const data = useAsync(() => withCache(`exams:${user?.uid}`, getMyExams), [user?.uid]);
  return (
    <>
      <PageHeader title="İmtahan cədvəli" text={data.data?.session ? data.data.session.title : 'Fənlər üzrə imtahan vaxtlarınız.'} />
      <OfflineStatus />
      {data.loading ? <ListSkeleton rows={3} /> : data.error ? <ErrorState message={data.error} onRetry={data.reload} /> : !data.data?.session ? (
        <EmptyState title="İmtahan cədvəli hələ dərc olunmayıb" icon={<NotebookPen className="size-7" aria-hidden />} />
      ) : (
        <>
          {data.data.session.note && <p role="note" className="mb-4 rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-sm">{data.data.session.note}</p>}
          <Content data={data.data} reload={data.reload} />
        </>
      )}
    </>
  );
}
