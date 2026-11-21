import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarCheck, CalendarDays, Clock, Megaphone } from 'lucide-react';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { announcementsApi, eventsApi, isSampleMode, materialsApi } from '@/services/content';
import { useAuth } from '@/context/AuthContext';
import { dayFromJsDate, dayHeading, findGroup, groups, lessonsOfGroup, lessonView, variantLabel } from '@/data/timetable';
import { ADPK_NAME, AdpkLogo } from '@/components/Logo';
import { AnnouncementCard, EventCard, MaterialCard } from '@/components/cards';
import { ButtonLink, Card, EmptyState, ErrorState, ListSkeleton, SampleNotice } from '@/components/ui';
import { useSiteSettings } from '@/services/site';
import { SpecialtyCarousel } from '@/components/SpecialtyCard';
import { useSpecialties } from '@/services/specialties';

function TodayPanel() {
  const { profile } = useAuth();
  const group = findGroup(profile?.group);
  const day = dayFromJsDate(new Date().getDay());
  const today = group && day ? lessonsOfGroup(group.code).filter((l) => l.day === day) : [];
  const note = (text: string) => <p className="rounded-xl bg-surface-2 p-3.5 text-sm text-muted">{text}</p>;
  return (
    <Card className="p-5 shadow-pop">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-muted">Bu gün{group ? ` · ${group.code}` : ''}</p>
          <h2 className="text-lg font-bold">{day ? dayHeading(day) : 'Həftə sonu'}</h2>
        </div>
        <Clock className="size-5 text-brand" aria-hidden />
      </div>
      <div className="mt-4 grid gap-2.5">
        {!group && note('Bugünkü dərslərinizi görmək üçün daxil olun və profilinizdə qrupu seçin.')}
        {group && !day && note('Bu gün həftə sonudur, cədvəldə dərs yoxdur.')}
        {group && day && today.length === 0 && note('Bu gün üçün cədvəldə dərs görünmür.')}
        {today.map((l, i) => {
          const v = lessonView(l);
          const variant = variantLabel(l);
          return (
            <div key={`${l.day}-${l.lesson}-${l.week}-${l.subgroup ?? 0}-${i}`} className="flex items-center gap-3 rounded-xl bg-surface-2 p-3">
              <div className="w-14 shrink-0 text-center text-sm font-bold text-brand">{l.start}<div className="text-xs font-medium text-muted">{l.end}</div></div>
              <div className="min-w-0"><p className="truncate font-semibold">{v.subject}</p><p className="truncate text-xs text-muted">{[v.kind, variant, v.room ? `Otaq ${v.room}` : 'Otaq göstərilməyib'].filter(Boolean).join(' · ')}</p></div>
            </div>
          );
        })}
      </div>
      <Link to="/schedule" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">Dərs cədvəlinə bax <ArrowRight className="size-4" aria-hidden /></Link>
    </Card>
  );
}

const quickLinks = [
  { to: '/schedule', title: 'Dərs cədvəli', text: 'Qrupunuzun həftəlik cədvəli', icon: CalendarDays },
  { to: '/announcements', title: 'Elanlar', text: 'Rəsmi elanlar və xəbərlər', icon: Megaphone },
  { to: '/materials', title: 'Materiallar', text: 'Mühazirə və tədris materialları', icon: BookOpen },
  { to: '/events', title: 'Tədbirlər', text: 'Yaxın tədbirlər və qeydiyyat', icon: CalendarCheck },
];

function QuickAccess() {
  return (
    <nav aria-label="Sürətli keçidlər" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {quickLinks.map(({ to, title, text, icon: Icon }) => (
        <Link key={to} to={to} className="group flex min-h-24 flex-col justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-pop">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-brand-ink"><Icon className="size-5" aria-hidden /></span>
          <span>
            <span className="block text-base font-bold leading-tight">{title}</span>
            <span className="mt-0.5 block text-xs text-muted sm:text-sm">{text}</span>
          </span>
        </Link>
      ))}
    </nav>
  );
}

function SectionHead({ id, title, to, linkText = 'Hamısı' }: { id: string; title: string; to: string; linkText?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4 border-b border-line pb-3">
      <h2 id={id} className="text-3xl font-bold sm:text-4xl">{title}</h2>
      <Link to={to} className="-mb-1 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-brand hover:underline">{linkText}<ArrowRight className="size-4" aria-hidden /></Link>
    </div>
  );
}

/** Home yalnız gündəlik lazım olanı göstərir: qısa hero, ixtisaslar, son elanlar, materiallar, tədbirlər. */
export default function Home() {
  useSeo('Sosial İş', 'Azərbaycan Dövlət Pedaqoji Kollecinin Sosial İş, KŞATS və KŞŞİ ixtisasları üçün elanlar, dərs materialları, dərs cədvəli və tədbirlər bir yerdə.');
  const { user } = useAuth();
  const specs = useSpecialties();
  const site = useSiteSettings();
  const ann = useAsync(() => announcementsApi.list(), []);
  const ev = useAsync(() => eventsApi.list(), []);
  const mat = useAsync(() => materialsApi.list(), []);
  const now = new Date().toISOString();
  const upcoming = (ev.data ?? []).filter((e) => e.startsAt >= now).slice(0, 3);
  const stats = [
    { value: specs.length, label: 'İxtisas' },
    { value: groups.length, label: 'Qrup' },
    { value: isSampleMode ? 0 : mat.data?.length ?? 0, label: 'Material' },
    { value: isSampleMode ? 0 : upcoming.length, label: 'Yaxın tədbir' },
  ].filter((x) => x.value > 0);

  return (
    <>
      <section className="relative overflow-hidden border-b border-line bg-gradient-to-b from-brand-soft/60 to-bg">
        <div aria-hidden className="hero-pattern pointer-events-none absolute inset-0" />
        <div className="relative mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 sm:py-16 lg:grid-cols-[1.25fr_1fr] lg:items-center">
          <div className="rise">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-line bg-surface py-1.5 pl-1.5 pr-4 shadow-card">
              <AdpkLogo className="size-8" />
              <span className="text-sm font-semibold text-brand-dark dark:text-brand">{ADPK_NAME}</span>
            </div>
            <h1 className="mt-5 max-w-2xl text-4xl font-bold leading-[1.05] sm:text-6xl">{site.homeTitle}</h1>
            <p className="mt-4 max-w-xl text-base text-muted sm:text-lg">{site.homeText}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              {user ? (
                <ButtonLink to="/dashboard" size="lg">Kabinet</ButtonLink>
              ) : (
                <>
                  <ButtonLink to="/register" size="lg">Qeydiyyatdan keç</ButtonLink>
                  <ButtonLink to="/login" variant="secondary" size="lg">Daxil ol</ButtonLink>
                </>
              )}
            </div>
            {stats.length > 0 && (
              <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-4 border-t border-line pt-5">
                {stats.map((x) => (
                  <div key={x.label} className="flex flex-col-reverse">
                    <dt className="mt-1 text-sm text-muted">{x.label}</dt>
                    <dd className="tabular font-display text-3xl font-bold leading-none text-brand">{x.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <div className="rise rise-2"><TodayPanel /></div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-12 px-4 pt-10 sm:px-6">
        {isSampleMode && <SampleNotice />}

        <QuickAccess />

        <section aria-labelledby="spec-h">
          <SectionHead id="spec-h" title="İxtisaslar" to="/about" linkText="Hamısı" />
          <SpecialtyCarousel items={specs} />
        </section>

        <section aria-labelledby="ann-h">
          <SectionHead id="ann-h" title="Son elanlar" to="/announcements" />
          {ann.loading ? <ListSkeleton rows={3} /> : ann.error ? <ErrorState message={ann.error} onRetry={ann.reload} /> :
            ann.data?.length ? <div className="grid gap-4 md:grid-cols-3">{ann.data.slice(0, 3).map((a) => <AnnouncementCard key={a.id} a={a} />)}</div> :
              <EmptyState title="Hələ elan yoxdur" text="Yeni elanlar yayımlandıqda burada görünəcək." />}
        </section>

        <section aria-labelledby="mat-h">
          <SectionHead id="mat-h" title="Son materiallar" to="/materials" />
          {mat.loading ? <ListSkeleton rows={2} /> : mat.error ? <ErrorState message={mat.error} onRetry={mat.reload} /> :
            mat.data?.length ? <div className="grid gap-4 md:grid-cols-3">{mat.data.slice(0, 3).map((m) => <MaterialCard key={m.id} m={m} />)}</div> :
              <EmptyState title="Material hələ əlavə olunmayıb" />}
        </section>

        <section aria-labelledby="ev-h">
          <SectionHead id="ev-h" title="Yaxın tədbirlər" to="/events" />
          {ev.loading ? <ListSkeleton rows={2} /> : ev.error ? <ErrorState message={ev.error} onRetry={ev.reload} /> :
            upcoming.length ? <div className="grid gap-4 md:grid-cols-3">{upcoming.map((e) => <EventCard key={e.id} e={e} />)}</div> :
              <EmptyState title="Yaxın tədbir planlaşdırılmayıb" text="Tədbir əlavə olunduqda burada görünəcək." />}
        </section>
      </div>
    </>
  );
}
