import { CalendarClock, Clock } from 'lucide-react';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { Badge, Card, EmptyState, ErrorState, ListSkeleton, PageHeader, cx } from '@/components/ui';
import { countdownLabel, dayLabel, todayIso, weekdayLabel } from '@/lib/schedule';
import { getMyExams, type ExamItem, type MyExams } from '@/services/exams';

const PROBLEMS = {
  unverified: ['Hesabınız tələbə siyahısı ilə təsdiqlənməyib', 'İmtahan vaxtlarınızı görmək üçün şöbəyə müraciət edin: admin hesabınızı adınızla bağlamalıdır.'],
  ambiguous: ['Eyni ad-soyadlı tələbə var', 'Başqasının cədvəli göstərilməsin deyə şöbə hesabınızı əl ilə bağlamalıdır.'],
  missing: ['Sizin üçün imtahan tapılmadı', 'Səhv olduğunu düşünürsünüzsə, şöbəyə müraciət edin.'],
} as const;

function ExamCard({ item, today }: { item: ExamItem; today: string }) {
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

function Content({ data }: { data: MyExams }) {
  const today = todayIso();
  if (data.state !== 'matched') {
    const [title, text] = PROBLEMS[data.state ?? 'missing'];
    return <EmptyState title={title} text={text} />;
  }
  const upcoming = data.items.filter((i) => !i.date || i.date >= today);
  const past = data.items.filter((i) => !!i.date && i.date < today);
  return (
    <div className="grid gap-3">
      {data.student && <p className="break-words text-sm text-muted"><strong className="text-ink">{data.student.name}</strong> · {data.student.group}</p>}
      {upcoming.length ? upcoming.map((i, n) => <ExamCard key={n} item={i} today={today} />) : <EmptyState title="Qarşıda imtahan yoxdur" />}
      {past.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm font-bold">Keçmiş imtahanlar ({past.length})</summary>
          <div className="mt-3 grid gap-3">{past.map((i, n) => <ExamCard key={n} item={i} today={today} />)}</div>
        </details>
      )}
    </div>
  );
}

export default function Exams() {
  useSeo('İmtahan cədvəli', undefined, { noindex: true });
  const data = useAsync(getMyExams, []);
  return (
    <>
      <PageHeader title="İmtahan cədvəli" text={data.data?.session ? data.data.session.title : 'Fənlər üzrə imtahan vaxtlarınız.'} />
      {data.loading ? <ListSkeleton rows={3} /> : data.error ? <ErrorState message={data.error} onRetry={data.reload} /> : !data.data?.session ? (
        <EmptyState title="İmtahan cədvəli hələ dərc olunmayıb" icon={<CalendarClock className="size-7" aria-hidden />} />
      ) : (
        <>
          {data.data.session.note && <p role="note" className="mb-4 rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-sm">{data.data.session.note}</p>}
          <Content data={data.data} />
        </>
      )}
    </>
  );
}
