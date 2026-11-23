import { useEffect, useState } from 'react';
import { CalendarClock, CalendarPlus, Clock, UserCheck, UserRound, Users } from 'lucide-react';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { useToast } from '@/components/Toast';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, ListSkeleton, PageHeader, SelectField, TextField, cx } from '@/components/ui';
import { buildIcs, countdownLabel, dayLabel, todayIso, weekdayLabel } from '@/lib/colloquium';
import {
  getMyColloquium, linkColloquiumStudent, MIN_SEARCH, resetColloquiumStudent, searchColloquiumStudents,
  type ColloquiumGroupItem, type ColloquiumItem, type MyColloquium, type StudentChoice,
} from '@/services/colloquium';
import { friendlyError } from '@/utils/errors';

type Tab = 'mine' | 'group';

const timeText = (i: { start?: string; end?: string }) => (i.start && i.end ? `${i.start}–${i.end}` : null);

/** Bir kollokvium kartı (tələbənin öz vaxtı və ya qrupun ümumi sətri). */
function ExamCard({ item, today }: { item: ColloquiumItem | ColloquiumGroupItem; today: string }) {
  const isToday = item.status === 'scheduled' && item.date === today;
  const past = item.status === 'scheduled' && !!item.date && item.date < today;
  const time = timeText(item);
  const students = 'students' in item ? item.students : undefined;
  const left = item.status === 'scheduled' && item.date && !isToday ? countdownLabel(item.date, today) : null;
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
            {left && <Badge tone="brand">{left}</Badge>}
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

/**
 * «Özünüzü tapın»: qrupu seç, soyadı yaz, siyahıdan ata adı ilə tam adını seç.
 * Eyni qrupda eyni soyad və adlı iki tələbə olarsa, onları yalnız ata adı fərqləndirir; seçim bu səbəbdən tələbənin özünə verilir.
 */
function StudentPicker({ data, onDone }: { data: MyColloquium; onDone: () => void }) {
  const toast = useToast();
  const [group, setGroup] = useState(data.defaults.group ?? '');
  const [query, setQuery] = useState(data.defaults.query ?? '');
  const [results, setResults] = useState<StudentChoice[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const ready = !!group && query.trim().length >= MIN_SEARCH;

  useEffect(() => {
    if (!ready) { setResults(null); return; }
    let alive = true;
    setSearching(true);
    const t = setTimeout(() => {
      searchColloquiumStudents(group, query)
        .then((r) => { if (alive) setResults(r); })
        .catch((e) => { if (alive) { setResults([]); toast.error(friendlyError(e)); } })
        .finally(() => { if (alive) setSearching(false); });
    }, 300);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, query, ready]);

  async function choose(s: StudentChoice) {
    setBusyId(s.id);
    try { await linkColloquiumStudent(s.id); onDone(); }
    catch (e) { toast.error(friendlyError(e)); setBusyId(null); }
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold"><UserRound className="size-5 text-brand" aria-hidden />Özünüzü tapın</h2>
      <p className="mt-1 text-sm text-muted">Qrupunuzu seçin, soyadınızı yazın və siyahıdan <strong className="text-ink">öz tam adınızı (ata adı ilə)</strong> seçin. Eyni ad və soyadlı tələbələri ata adı fərqləndirir. Seçiminiz yadda qalır, bir dəfə etmək kifayətdir.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-[14rem_1fr]">
        <SelectField label="Qrup" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">Qrupu seçin</option>
          {data.groups.map((g) => <option key={g} value={g}>{g}</option>)}
        </SelectField>
        <TextField label="Soyad" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Məs.: Əliyeva" autoComplete="off"
          hint={`Ən azı ${MIN_SEARCH} hərf. Ə, İ, Ş… yerinə E, I, S yazsanız da tapılır.`} />
      </div>
      <div className="mt-4" aria-live="polite">
        {!ready ? <p className="text-sm text-muted">Qrupu seçib soyadı yazın.</p>
          : searching && !results ? <p className="text-sm text-muted">Axtarılır…</p>
          : results && results.length === 0 ? <p className="text-sm text-muted">Bu qrupda belə tələbə tapılmadı. Qrupu və soyadın yazılışını yoxlayın. Adınız yenə də görünmürsə, şöbəyə müraciət edin.</p>
          : (
            <ul className="grid gap-2">
              {results?.map((s) => (
                <li key={s.id}>
                  <button type="button" disabled={busyId !== null} onClick={() => void choose(s)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3 text-left font-semibold transition hover:border-brand hover:bg-brand-soft disabled:opacity-60">
                    <span className="break-words">{s.name}</span>
                    <span className="shrink-0 text-xs font-bold text-brand">{busyId === s.id ? 'Seçilir…' : 'Bu mənəm'}</span>
                  </button>
                </li>
              ))}
              {results && results.length >= 8 && <li className="text-xs text-muted">Nəticələr çoxdur: soyadı tam yazaraq daraldın.</li>}
            </ul>
          )}
      </div>
    </Card>
  );
}

function downloadIcs(items: ColloquiumItem[], name: string) {
  const ics = buildIcs(items, name);
  if (!ics) return;
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = 'kollokvium.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** /dashboard/colloquium — tələbənin kollokvium vaxtları (ata adı ilə dəqiq tapılır) və qrupun ümumi cədvəli. */
export default function Colloquium() {
  useSeo('Kollokvium', undefined, { noindex: true });
  const toast = useToast();
  const data = useAsync(getMyColloquium, []);
  const [tab, setTab] = useState<Tab>('mine');
  const [notMe, setNotMe] = useState(false);
  const [resetting, setResetting] = useState(false);
  const today = todayIso();
  const d = data.data;
  const me = d?.identity?.state === 'matched' ? d.identity : null;

  async function reset() {
    setResetting(true);
    try { await resetColloquiumStudent(); setNotMe(false); setTab('mine'); data.reload(); }
    catch (e) { toast.error(friendlyError(e)); } finally { setResetting(false); }
  }

  return (
    <>
      <PageHeader title="Kollokvium" text={d?.session ? `${d.session.title}: fənlər üzrə tarix və saatlarınız.` : 'Fənlər üzrə kollokvium tarix və saatlarınız.'} />
      {data.loading ? <ListSkeleton rows={3} /> : data.error ? <ErrorState message={data.error} onRetry={data.reload} /> : !d?.session ? (
        <EmptyState title="Kollokvium cədvəli hələ dərc olunmayıb" text="Cədvəl dərc olunanda burada görünəcək." icon={<CalendarClock className="size-7" aria-hidden />} />
      ) : !me ? (
        <>
          {d.session.note && <p role="note" className="mb-4 rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-sm">{d.session.note}</p>}
          <StudentPicker data={d} onDone={data.reload} />
        </>
      ) : (
        <>
          {d.session.note && <p role="note" className="mb-4 rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-sm">{d.session.note}</p>}
          <Card className="mb-5 flex flex-wrap items-center gap-3 p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"><UserCheck className="size-5" aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <p className="break-words font-bold leading-snug">{me.name}</p>
              <p className="text-sm text-muted">{me.group}</p>
            </div>
            {d.mine.some((i) => i.status === 'scheduled' && i.start) && (
              <Button size="sm" variant="secondary" onClick={() => downloadIcs(d.mine, me.name)}><CalendarPlus className="size-4" aria-hidden />Təqvimə əlavə et</Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => setNotMe(true)}>Bu mən deyiləm</Button>
          </Card>
          <div role="tablist" aria-label="Kollokvium görünüşü" className="mb-5 inline-flex rounded-full border border-line bg-surface-2 p-1">
            {([['mine', `Mənim vaxtlarım (${d.mine.length})`], ['group', 'Qrupun cədvəli']] as [Tab, string][]).map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={cx('rounded-full px-4 py-1.5 text-sm font-semibold transition', tab === k ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink')}>{label}</button>
            ))}
          </div>
          {tab === 'mine' ? (
            d.mine.length ? <List items={d.mine} today={today} empty="" /> : (
              <Card className="p-2"><EmptyState title="Sizin üçün kollokvium sətri yoxdur" text="Siz cədvəldə varsınız, amma bu cədvəldə sizə fənn yazılmayıb. Səhv olduğunu düşünürsünüzsə, şöbəyə müraciət edin." /></Card>
            )
          ) : (
            <List items={d.group} today={today} empty="Qrup üçün kollokvium tapılmadı" />
          )}
        </>
      )}
      <ConfirmDialog open={notMe} title="Bu siz deyilsiniz?" confirmLabel="Bəli, başqa tələbəni seçəcəyəm" loading={resetting} onClose={() => setNotMe(false)} onConfirm={() => void reset()}
        text="Cari seçim silinəcək və özünüzü yenidən tapa biləcəksiniz. Eyni ad-soyadlı tələbələrdə ata adınıza diqqət edin." />
    </>
  );
}
