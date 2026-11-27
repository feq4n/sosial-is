import { useMemo, useState } from 'react';
import { Clock, DoorOpen, Search, UserRound, Users } from 'lucide-react';
import { Badge, Card, EmptyState, SelectField, TextField } from '@/components/ui';
import {
  dayFromJsDate, dayHeading, lessonView, listRooms, lessonsInRoom, matchingRooms, normalizeRoomQuery,
  specialtyLabel, findGroup, timetableDays, type Lesson, type LessonWeek,
} from '@/data/timetable';
import { cx } from '@/components/ui';

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
type WeekChoice = 'both' | 'upper' | 'lower';

/** Eyni otaq, gün və dərs yerində olan variantları (üst/alt həftə, yarımqrup, birgə keçilən qruplar) bir blokda toplayır. */
function slots(list: Lesson[]) {
  const map = new Map<number, Lesson[]>();
  for (const l of list) map.set(l.lesson, [...(map.get(l.lesson) ?? []), l]);
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([no, items]) => ({ no, items }));
}

/** Eyni fənn + müəllim + həftə + yarımqrup olan qrupları bir sətirdə birləşdirir (birgə mühazirə). */
function merge(items: Lesson[]) {
  const out = new Map<string, { l: Lesson; groups: string[] }>();
  for (const l of items) {
    const key = [l.subject, l.teacher, l.week, l.subgroup, l.pending].join('|');
    const cur = out.get(key);
    if (cur) cur.groups.push(l.group); else out.set(key, { l, groups: [l.group] });
  }
  return [...out.values()];
}

function Entry({ l, groups }: { l: Lesson; groups: string[] }) {
  const v = lessonView(l);
  return (
    <div>
      <p className="flex flex-wrap items-center gap-1.5">
        {v.week && <Badge tone="accent">{v.week}</Badge>}
        {v.subgroup && <Badge>{v.subgroup}</Badge>}
        {l.room && <Badge tone="neutral"><DoorOpen className="mr-1 inline size-3" aria-hidden />Otaq {l.room}</Badge>}
      </p>
      <p className={cx('mt-1 font-semibold', l.pending && 'text-muted')}>{v.subject}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        {v.teacher && <span className="inline-flex items-center gap-1"><UserRound className="size-3.5" aria-hidden />{v.teacher}</span>}
        <span className="inline-flex items-center gap-1">
          <Users className="size-3.5" aria-hidden />
          {groups.map((g, i) => {
            const grp = findGroup(g);
            return <span key={g}>{i > 0 && ', '}{g}{grp && i === 0 && groups.length === 1 ? ` · ${specialtyLabel(grp.specialty)}` : ''}</span>;
          })}
        </span>
      </p>
    </div>
  );
}

/** Otaq nömrəsi yazılır, həmin otaqda seçilmiş gün kimin hansı dərsi olduğu göstərilir. */
export function RoomSearch({ initialRoom = '', onRoomChange }: { initialRoom?: string; onRoomChange?: (room: string) => void }) {
  const today = dayFromJsDate(new Date().getDay());
  const [query, setQuery] = useState(initialRoom);
  const [day, setDay] = useState<number>(today ?? 1);
  const [week, setWeek] = useState<WeekChoice>('both');
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  const q = normalizeRoomQuery(query);
  const rooms = useMemo(() => (q ? matchingRooms(q) : []), [q]);
  const all = useMemo(() => (q ? lessonsInRoom(q, day) : []), [q, day]);
  const visible = all.filter((l) => week === 'both' || l.week === 'all' || l.week === (week as LessonWeek));
  const blocks = slots(visible);
  const suggestions = useMemo(() => listRooms(), []);

  const setQ = (v: string) => { setQuery(v); onRoomChange?.(v); };

  return (
    <div>
      <Card className="mb-6 p-4 sm:p-5">
        <form role="search" aria-label="Otaq axtarışı" onSubmit={(e) => e.preventDefault()} className="grid gap-3 sm:grid-cols-[1fr_14rem_12rem]">
          <TextField
            label="Otaq nömrəsi" value={query} onChange={(e) => setQ(e.target.value)} placeholder="Məs.: 210"
            inputMode="search" autoComplete="off" list="room-suggestions" maxLength={30}
            hint={suggestions.length ? `Cədvəldəki otaqlar: ${suggestions.slice(0, 12).join(', ')}${suggestions.length > 12 ? '…' : ''}` : undefined}
          />
          <SelectField label="Gün" value={day} onChange={(e) => setDay(Number(e.target.value))}>
            {timetableDays.map((d) => <option key={d.no} value={d.no}>{dayHeading(d.no)}{today === d.no ? ' (bu gün)' : ''}</option>)}
          </SelectField>
          <SelectField label="Həftə" value={week} onChange={(e) => setWeek(e.target.value as WeekChoice)}>
            <option value="both">Üst və alt həftə</option>
            <option value="upper">Üst həftə</option>
            <option value="lower">Alt həftə</option>
          </SelectField>
        </form>
        <datalist id="room-suggestions">{suggestions.map((r) => <option key={r} value={r} />)}</datalist>
        {today === null && <p className="mt-3 text-sm text-muted">Bu gün həftə sonudur, dərs yoxdur. İstədiyiniz günü seçib otağa baxa bilərsiniz.</p>}
      </Card>

      {!q ? (
        <Card className="p-2"><EmptyState icon={<Search className="size-6" aria-hidden />} title="Otaq nömrəsini yazın" text="Məsələn 210 yazanda həmin otaqda seçilmiş gün hansı qrupun, hansı müəllimlə, hansı saatda dərsi olduğu görünəcək." /></Card>
      ) : rooms.length === 0 ? (
        <Card className="p-2"><EmptyState title="Belə otaq cədvəldə yoxdur" text={`«${query.trim()}» üzrə heç bir dərs tapılmadı. Nömrəni yoxlayın.`} /></Card>
      ) : (
        <section aria-live="polite" aria-label={`Otaq ${q} üzrə cədvəl`}>
          <h2 className="mb-1 flex flex-wrap items-center gap-2 text-lg font-bold">
            Otaq {rooms.join(' / ')} <Badge tone="brand">{dayHeading(day)}</Badge>{today === day && <Badge tone="accent">Bu gün</Badge>}
          </h2>
          <p className="mb-4 text-sm text-muted">{blocks.length ? `${visible.length} dərs` : 'Bu gün bu otaqda cədvəldə dərs yoxdur.'}{week !== 'both' && blocks.length ? ' (seçilmiş həftə + hər həftə keçilənlər)' : ''}</p>
          {blocks.length === 0 ? (
            <Card className="p-2"><EmptyState title="Bu gün otaq boşdur" text="Seçilmiş gün və həftə üçün bu otaqda dərs yoxdur." /></Card>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {blocks.map(({ no, items }) => {
                const first = items[0];
                const live = today === day && nowMin >= toMinutes(first.start) && nowMin < toMinutes(first.end);
                return (
                  <li key={no} className={cx('rounded-2xl border bg-surface p-4 shadow-card', live ? 'border-brand ring-2 ring-brand/20' : 'border-line')}>
                    <p className="flex items-center gap-1.5 text-sm font-bold text-brand">
                      <Clock className="size-3.5" aria-hidden />{first.start} – {first.end}
                      {live && <Badge tone="brand" className="ml-1">İndi</Badge>}
                      <span className="ml-auto text-xs font-medium text-muted">Dərs {no}</span>
                    </p>
                    <div className="mt-2 grid gap-2.5 [&>div+div]:border-t [&>div+div]:border-line [&>div+div]:pt-2.5">
                      {merge(items).map(({ l, groups }, i) => <Entry key={`${l.week}-${l.subgroup ?? 0}-${i}`} l={l} groups={groups} />)}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
