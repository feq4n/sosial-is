import { Link } from 'react-router-dom';
import { ArrowRight, Bell, CalendarDays, GraduationCap } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { useNotifications } from '@/hooks/useNotifications';
import { announcementsApi, eventsApi, materialsApi } from '@/services/content';
import { formsApi } from '@/services/forms';
import { formatDateTime } from '@/utils/format';
import { dayFromJsDate, dayHeading, findGroup, lessonsOfGroup, lessonView, shiftLabel, specialtyLabel, variantLabel } from '@/data/timetable';
import { AnnouncementCard, EventCard, MaterialCard } from '@/components/cards';
import { Badge, Card, EmptyState, ErrorState, ListSkeleton, PageHeader } from '@/components/ui';

export default function Overview() {
  useSeo('Kabinet', undefined, { noindex: true });
  const { profile, user } = useAuth();
  const n = useNotifications();
  const data = useAsync(async () => {
    const [a, e, m, f] = await Promise.all([announcementsApi.list(), eventsApi.list(), materialsApi.list(), formsApi.myResponses().catch(() => [])]);
    return { a: a.slice(0, 3), e: e.filter((x) => x.startsAt >= new Date().toISOString()).slice(0, 2), m: m.slice(0, 3), f: f.slice(0, 3) };
  }, []);
  const group = findGroup(profile?.group);
  const day = dayFromJsDate(new Date().getDay());
  const today = group && day ? lessonsOfGroup(group.code).filter((x) => x.day === day) : [];

  return (
    <>
      <PageHeader title={`Xoş gəldiniz, ${profile?.firstName ?? 'tələbə'}!`} text="Bu gün üçün vacib olanlar bir yerdə." />
      {data.loading ? <ListSkeleton rows={3} /> : data.error ? <ErrorState message={data.error} onRetry={data.reload} /> : (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-lg font-bold"><CalendarDays className="size-5 text-brand" aria-hidden />{day ? dayHeading(day) : 'Həftə sonu'}</h2><Link to="/dashboard/schedule" className="text-sm font-semibold text-brand hover:underline">Şəxsi cədvəl</Link></div>
            {!group ? <div className="mt-4 rounded-xl bg-surface-2 p-4 text-sm text-muted">Dərs cədvəlinizi görmək üçün profilinizdə ixtisas və qrupu seçin. <Link to="/dashboard/profile" className="font-semibold text-brand hover:underline">Profilə keç</Link></div> :
              !day ? <p className="mt-4 rounded-xl bg-surface-2 p-4 text-sm text-muted">Bu gün həftə sonudur, cədvəldə dərs yoxdur.</p> :
              today.length ? <ul className="mt-4 grid gap-2.5">{today.map((l, i) => { const v = lessonView(l); const variant = variantLabel(l); return <li key={`${l.day}-${l.lesson}-${l.week}-${l.subgroup ?? 0}-${i}`} className="flex items-center gap-3 rounded-xl bg-surface-2 p-3"><span className="w-24 shrink-0 text-sm font-bold text-brand">{l.start} – {l.end}</span><span className="min-w-0 truncate font-semibold">{v.subject}{variant && <span className="ml-2 text-xs font-medium text-muted">{variant}</span>}</span><span className="ml-auto shrink-0 text-xs text-muted">{v.room ?? ''}</span></li>; })}</ul> :
              <p className="mt-4 rounded-xl bg-surface-2 p-4 text-sm text-muted">Bu gün üçün dərs görünmür.</p>}
          </Card>
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-lg font-bold"><GraduationCap className="size-5 text-brand" aria-hidden />Profil xülasəsi</h2>
            <dl className="mt-4 grid gap-2 text-sm">
              <div className="flex justify-between gap-3"><dt className="shrink-0 text-muted">Ad</dt><dd className="min-w-0 text-right font-semibold">{profile?.firstName} {profile?.lastName}</dd></div>
              <div className="flex justify-between gap-3"><dt className="shrink-0 text-muted">E-poçt</dt><dd className="min-w-0 truncate font-semibold" title={user?.email ?? undefined}>{user?.email}</dd></div>
              <div className="flex justify-between gap-3"><dt className="shrink-0 text-muted">İxtisas</dt><dd className="min-w-0 text-right font-semibold">{group ? specialtyLabel(group.specialty) : '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="shrink-0 text-muted">Qrup</dt><dd className="min-w-0 text-right font-semibold">{group?.code ?? '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="shrink-0 text-muted">Növbə</dt><dd className="min-w-0 text-right font-semibold">{group ? shiftLabel(group.shift) : '—'}</dd></div>
            </dl>
            <Link to="/dashboard/notifications" className="mt-4 flex items-center justify-between rounded-xl bg-brand-soft px-3 py-2.5 text-sm font-semibold text-brand"><span className="flex items-center gap-2"><Bell className="size-4" aria-hidden />Bildirişlər</span>{n.unread > 0 ? <Badge tone="accent">{n.unread} yeni</Badge> : <span className="text-muted">Yeni yoxdur</span>}</Link>
          </Card>

          <section className="lg:col-span-3" aria-labelledby="my-forms-h">
            <div className="mb-3 flex items-center justify-between"><h2 id="my-forms-h" className="text-lg font-bold">Form cavablarım</h2><Link className="text-sm font-semibold text-brand hover:underline" to="/dashboard/forms">Hamısı</Link></div>
            {data.data?.f.length ? (
              <Card className="divide-y divide-line">
                {data.data.f.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                    <div className="min-w-0"><p className="truncate font-semibold">{r.title || 'Adsız form'}</p><p className="text-xs text-muted">{formatDateTime(r.submittedAt)}</p></div>
                    <div className="flex items-center gap-3"><Badge tone="success">Göndərilib</Badge><Link className="text-sm font-semibold text-brand hover:underline" to={`/dashboard/forms/${r.formId}`}>Bax</Link></div>
                  </div>
                ))}
              </Card>
            ) : <p className="rounded-2xl border border-dashed border-line px-5 py-6 text-center text-sm text-muted">Hələ heç bir formu doldurmamısınız.</p>}
          </section>
          <section className="lg:col-span-2"><div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">Son elanlar</h2><Link className="text-sm font-semibold text-brand hover:underline" to="/announcements">Hamısı</Link></div>
            {data.data?.a.length ? <div className="grid gap-3">{data.data.a.map((a) => <AnnouncementCard key={a.id} a={a} />)}</div> : <EmptyState title="Hələ elan yoxdur" />}</section>
          <section><div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">Yaxın tədbirlər</h2><Link className="text-sm font-semibold text-brand hover:underline" to="/events">Hamısı</Link></div>
            {data.data?.e.length ? <div className="grid gap-3">{data.data.e.map((e) => <EventCard key={e.id} e={e} />)}</div> : <EmptyState title="Yaxın tədbir yoxdur" />}</section>
          <section className="lg:col-span-3"><div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">Ən son materiallar</h2><Link className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline" to="/materials">Bütün materiallar <ArrowRight className="size-4" aria-hidden /></Link></div>
            {data.data?.m.length ? <div className="grid gap-3 md:grid-cols-3">{data.data.m.map((m) => <MaterialCard key={m.id} m={m} />)}</div> : <EmptyState title="Material hələ əlavə olunmayıb" />}</section>
        </div>
      )}
    </>
  );
}
