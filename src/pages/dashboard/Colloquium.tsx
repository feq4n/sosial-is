import { useState } from 'react';
import { CalendarClock, Clock, Users } from 'lucide-react';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { Badge, ButtonLink, Card, EmptyState, ErrorState, ListSkeleton, PageHeader, cx } from '@/components/ui';
import { dayLabel, todayIso, weekdayLabel } from '@/lib/colloquium';
import { getMyColloquium, type ColloquiumGroupItem, type ColloquiumItem } from '@/services/colloquium';

type Tab = 'mine' | 'group';

const timeText = (i: { start?: string; end?: string }) => (i.start && i.end ? `${i.start}–${i.end}` : null);

/** Bir kollokvium kartı (tələbənin öz vaxtı və ya qrupun ümumi sətri). */
function ExamCard({ item, today }: { item: ColloquiumItem | ColloquiumGroupItem; today: string }) {
  const isToday = item.status === 'scheduled' && item.date === today;
  const past = item.status === 'scheduled' && !!item.date && item.date < today;
  const time = timeText(item);
  const students = 'students' in item ? item.students : undefined;
  return (
    <Card className={cx('p-4 sm:p-5', isToday && 'border-brand/60 ring-1 ring-brand/30', past && 'opacity-70')}>
      <div className="flex flex-wrap items-start gap-4">
        <div className={cx('grid w-16 shrink-0 place-items-center rounded-xl px-2 py-2 text-center', item.status === 'scheduled' ? 'bg-brand-soft text-brand' : 'bg-surface-2 text-muted')}>
          {item.status === 'scheduled' && item.date ? (
            <>
              <span className="text-2xl font-extrabold leading-none">{Number(item.date.slice(8, 10))}</span>
              <span className="mt-0.5 text-xs font-semibold uppercase">{dayLabel(item.date).split(' ')[1].slice(0, 3)}</span>
            </>
          ) : <CalendarClock className="size-7" aria-hidden />}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold leading-snug">{item.subject}</h3>
          {item.status === 'scheduled' && item.date && (
            <p className="mt-1 text-sm text-muted">{dayLabel(item.date)}, {weekdayLabel(item.date)}{time ? <> · <span className="inline-flex items-center gap-1 font-semibold text-ink"><Clock className="size-3.5" aria-hidden />{time}</span></> : ' · saat sonra elan olunacaq'}</p>
          )}
          {item.status === 'teacher' && <p className="mt-1 text-sm text-muted">{item.message || 'Kollokvium müəllim tərəfindən keçiriləcək.'}</p>}
          {item.status === 'pending' && <p className="mt-1 text-sm text-muted">Tarix hələ təyin olunmayıb.</p>}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {isToday && <Badge tone="brand">Bu gün</Badge>}
            {past && <Badge>Keçib</Badge>}
            {item.status === 'teacher' && <Badge tone="accent">Müəllim keçirir</Badge>}
            {item.status === 'pending' && <Badge tone="warn">Tarix gözlənilir</Badge>}
            {item.format && <Badge tone="neutral">{item.format}</Badge>}
            {students !== undefined && <Badge><Users className="size-3" aria-hidden />{students} tələbə</Badge>}
          </div>
        </div>
      </div>
    </Card>
  );
}

function List({ items, today, empty }: { items: (ColloquiumItem | ColloquiumGroupItem)[]; today: string; empty: string }) {
  const upcoming = items.filter((i) => i.status !== 'scheduled' || !i.date || i.date >= today);
  const past = items.filter((i) => i.status === 'scheduled' && i.date && i.date < today);
  if (!items.length) return <EmptyState title={empty} />;
  return (
    <div className="grid gap-3">
      {upcoming.map((i, idx) => <ExamCard key={`${i.subject}-${i.date ?? i.status}-${idx}`} item={i} today={today} />)}
      {past.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm font-bold">Keçmiş kollokviumlar ({past.length})</summary>
          <div className="mt-3 grid gap-3">{past.map((i, idx) => <ExamCard key={`${i.subject}-${i.date}-${idx}`} item={i} today={today} />)}</div>
        </details>
      )}
    </div>
  );
}

/** /dashboard/colloquium — tələbənin kollokvium vaxtları (adı və qrupu ilə uyğunlaşdırılır) və qrupun ümumi cədvəli. */
export default function Colloquium() {
  useSeo('Kollokvium', undefined, { noindex: true });
  const data = useAsync(getMyColloquium, []);
  const [tab, setTab] = useState<Tab>('mine');
  const today = todayIso();
  const d = data.data;

  return (
    <>
      <PageHeader title="Kollokvium" text={d?.session ? `${d.session.title}: fənlər üzrə tarix və saatlarınız.` : 'Fənlər üzrə kollokvium tarix və saatlarınız.'} />
      {data.loading ? <ListSkeleton rows={3} /> : data.error ? <ErrorState message={data.error} onRetry={data.reload} /> : !d?.session ? (
        <EmptyState title="Kollokvium cədvəli hələ dərc olunmayıb" text="Cədvəl dərc olunanda burada görünəcək." icon={<CalendarClock className="size-7" aria-hidden />} />
      ) : !d.hasGroup ? (
        <Card className="p-2"><EmptyState title="Qrupunuz seçilməyib" text="Kollokvium vaxtlarınızın görünməsi üçün profilinizdə ixtisas və qrupu seçin." action={<ButtonLink to="/dashboard/profile" size="sm">Profilə keç</ButtonLink>} /></Card>
      ) : (
        <>
          {d.session.note && <p role="note" className="mb-4 rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-sm">{d.session.note}</p>}
          <div role="tablist" aria-label="Kollokvium görünüşü" className="mb-5 inline-flex rounded-full border border-line bg-surface-2 p-1">
            {([['mine', `Mənim vaxtlarım (${d.mine.length})`], ['group', 'Qrupun cədvəli']] as [Tab, string][]).map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={cx('rounded-full px-4 py-1.5 text-sm font-semibold transition', tab === k ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink')}>{label}</button>
            ))}
          </div>
          {tab === 'mine' ? (
            d.mine.length ? <List items={d.mine} today={today} empty="" /> : (
              <Card className="p-2">
                <EmptyState title="Adınıza kollokvium tapılmadı" text="Profilinizdəki soyad, ad və qrup cədvəldəkilə uyğun gəlməyə bilər. Profili yoxlayın və ya «Qrupun cədvəli» bölməsinə baxın. Yenə də səhv görürsünüzsə, şöbəyə müraciət edin."
                  action={<ButtonLink to="/dashboard/profile" size="sm" variant="secondary">Profili yoxla</ButtonLink>} />
              </Card>
            )
          ) : (
            <List items={d.group} today={today} empty="Qrup üçün kollokvium tapılmadı" />
          )}
        </>
      )}
    </>
  );
}
