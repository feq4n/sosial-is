import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock } from 'lucide-react';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { announcementsApi, eventsApi, isSampleMode, materialsApi } from '@/services/content';
import { useAuth } from '@/context/AuthContext';
import { dayFromJsDate, dayHeading, findGroup, lessonsOfGroup, lessonView, variantLabel } from '@/data/timetable';
import { AdpkLogo } from '@/components/Logo';
import { ICONS } from '@/components/icons';
import { AnnouncementCard, EventCard, MaterialCard } from '@/components/cards';
import { ButtonLink, Card, EmptyState, ErrorState, ListSkeleton, SampleNotice } from '@/components/ui';
import { useSiteSettings } from '@/services/site';
import { SpecialtyCarousel } from '@/components/SpecialtyCard';
import { useSpecialties } from '@/services/specialties';
import { useBranding, useFeatures, useHomeConfig, useText } from '@/services/siteConfig';
import { isExternalUrl, type HeroBgConfig, type HomeSectionId } from '@/lib/siteConfig';
import { mix, readableOn } from '@/lib/color';

/** Giriş bölməsinin fonu (şəkil/gradient) və üstündəki mətnin rəngi. Standartda heç nə dəyişmir. */
function heroLook(h: HeroBgConfig): { style?: React.CSSProperties; overlay?: string; light: boolean | null } {
  if (h.mode === 'image' && h.imageUrl) {
    return { style: { backgroundImage: `url("${h.imageUrl}")`, backgroundSize: 'cover', backgroundPosition: 'center' }, overlay: `rgba(0,0,0,${h.overlay / 100})`, light: true };
  }
  if (h.mode === 'gradient') {
    return { style: { backgroundImage: `linear-gradient(${h.angle}deg, ${h.from}, ${h.to})` }, light: readableOn(mix(h.from, h.to, 0.5)) === '#ffffff' };
  }
  return { light: null };
}

function TodayPanel() {
  const { profile } = useAuth();
  const t = useText();
  const group = findGroup(profile?.group);
  const day = dayFromJsDate(new Date().getDay());
  const today = group && day ? lessonsOfGroup(group.code).filter((l) => l.day === day) : [];
  const note = (text: string) => <p className="rounded-xl bg-surface-2 p-3.5 text-sm text-muted">{text}</p>;
  return (
    <Card className="p-5 shadow-pop">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-muted">{t('home.today.label')}{group ? ` · ${group.code}` : ''}</p>
          <h2 className="text-lg font-bold">{day ? dayHeading(day) : t('home.today.weekend')}</h2>
        </div>
        <Clock className="size-5 text-brand" aria-hidden />
      </div>
      <div className="mt-4 grid gap-2.5">
        {!group && note(t('home.today.noGroup'))}
        {group && !day && note(t('home.today.weekendNote'))}
        {group && day && today.length === 0 && note(t('home.today.noLessons'))}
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
      <Link to="/schedule" className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand hover:underline">{t('home.today.link')} <ArrowRight className="size-4" aria-hidden /></Link>
    </Card>
  );
}

function QuickAccess() {
  const { quickLinks } = useHomeConfig();
  if (!quickLinks.length) return null;
  const cls = 'group flex min-h-24 flex-col justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-pop';
  return (
    <nav aria-label="Sürətli keçidlər" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {quickLinks.map(({ id, to, title, text, icon }) => {
        const Icon = ICONS[icon];
        const body = (
          <>
            <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand transition group-hover:bg-brand group-hover:text-brand-ink"><Icon className="size-5" aria-hidden /></span>
            <span>
              <span className="block text-base font-bold leading-tight">{title}</span>
              {text && <span className="mt-0.5 block text-xs text-muted sm:text-sm">{text}</span>}
            </span>
          </>
        );
        return isExternalUrl(to)
          ? <a key={id} href={to} target="_blank" rel="noopener noreferrer" className={cls}>{body}</a>
          : <Link key={id} to={to} className={cls}>{body}</Link>;
      })}
    </nav>
  );
}

function SectionHead({ id, title, to, linkText }: { id: string; title: string; to: string; linkText?: string }) {
  const t = useText();
  return (
    <div className="mb-5 flex items-end justify-between gap-4 border-b border-line pb-3">
      <h2 id={id} className="text-2xl font-extrabold sm:text-3xl">{title}</h2>
      <Link to={to} className="-mb-1 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-brand hover:underline">{linkText ?? t('home.section.all')}<ArrowRight className="size-4" aria-hidden /></Link>
    </div>
  );
}

/** Home: bölmələrin sırası, görünüşü, sürətli keçidlər və say admin panelindən (Görünüş → Ana səhifə) idarə olunur. */
export default function Home() {
  useSeo('Sosial İş', 'Azərbaycan Dövlət Pedaqoji Kollecinin Sosial İş, KŞATS və KŞŞİ ixtisasları üçün elanlar, dərs materialları, dərs cədvəli və tədbirlər bir yerdə.');
  const { user } = useAuth();
  const specs = useSpecialties();
  const site = useSiteSettings();
  const t = useText();
  const home = useHomeConfig();
  const { registration } = useFeatures();
  const { orgName } = useBranding();
  const ann = useAsync(() => announcementsApi.list(), []);
  const ev = useAsync(() => eventsApi.list(), []);
  const mat = useAsync(() => materialsApi.list(), []);
  const now = new Date().toISOString();
  const upcoming = (ev.data ?? []).filter((e) => e.startsAt >= now).slice(0, home.counts.events);
  const stats = home.showStats ? [
    { value: isSampleMode ? 0 : mat.data?.length ?? 0, label: t('home.stats.materials') },
    { value: isSampleMode ? 0 : upcoming.length, label: t('home.stats.events') },
  ].filter((x) => x.value > 0) : [];

  const look = heroLook(home.hero);
  const onCustom = look.light !== null;
  const strong = onCustom ? (look.light ? 'text-white' : 'text-[#111111]') : '';
  const soft = onCustom ? (look.light ? 'text-white/85' : 'text-[#111111]/80') : 'text-muted';
  const hero = (
    <section key="hero" style={look.style} className={`relative overflow-hidden border-b border-line ${onCustom ? '' : 'bg-gradient-to-b from-brand-soft/60 to-bg'}`}>
      {look.overlay && <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: look.overlay }} />}
      {!onCustom && <div aria-hidden className="hero-pattern pointer-events-none absolute inset-0" />}
      <div className={`relative mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 sm:py-16 ${home.showTodayPanel ? 'lg:grid-cols-[1.25fr_1fr] lg:items-center' : ''}`}>
        <div className="rise">
          {home.showInstitutionChip && (
            <div className="inline-flex items-center gap-2.5 rounded-full border border-line bg-surface py-1.5 pl-1.5 pr-4 shadow-card">
              <AdpkLogo className="size-8" />
              <span className="text-sm font-semibold text-brand-dark dark:text-brand">{orgName}</span>
            </div>
          )}
          <h1 className={`mt-5 max-w-2xl text-3xl font-extrabold leading-[1.1] sm:text-5xl ${strong}`}>{site.homeTitle}</h1>
          <p className={`mt-4 max-w-xl text-base sm:text-lg ${soft}`}>{site.homeText}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            {user ? (
              <ButtonLink to="/dashboard" size="lg">{t('home.hero.cabinet')}</ButtonLink>
            ) : (
              <>
                {registration && <ButtonLink to="/register" size="lg">{t('home.hero.register')}</ButtonLink>}
                <ButtonLink to="/login" variant={registration ? 'secondary' : 'primary'} size="lg">{t('home.hero.login')}</ButtonLink>
              </>
            )}
          </div>
          {stats.length > 0 && (
            <dl className={`mt-8 flex flex-wrap gap-x-8 gap-y-4 border-t pt-5 ${onCustom ? (look.light ? 'border-white/30' : 'border-black/20') : 'border-line'}`}>
              {stats.map((x) => (
                <div key={x.label} className="flex flex-col-reverse">
                  <dt className={`mt-1 text-sm ${soft}`}>{x.label}</dt>
                  <dd className={`tabular font-display text-3xl font-extrabold leading-none ${onCustom ? strong : 'text-brand'}`}>{x.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {home.showTodayPanel && <div className="rise rise-2"><TodayPanel /></div>}
      </div>
    </section>
  );

  const sections: Record<Exclude<HomeSectionId, 'hero'>, ReactNode> = {
    quick: <QuickAccess key="quick" />,
    specialties: (
      <section key="specialties" aria-labelledby="spec-h">
        <SectionHead id="spec-h" title={t('home.section.specialties')} to="/about" />
        <SpecialtyCarousel items={specs} />
      </section>
    ),
    announcements: (
      <section key="announcements" aria-labelledby="ann-h">
        <SectionHead id="ann-h" title={t('home.section.announcements')} to="/announcements" />
        {ann.loading ? <ListSkeleton rows={3} /> : ann.error ? <ErrorState message={ann.error} onRetry={ann.reload} /> :
          ann.data?.length ? <div className="grid gap-4 md:grid-cols-3">{ann.data.slice(0, home.counts.announcements).map((a) => <AnnouncementCard key={a.id} a={a} />)}</div> :
            <EmptyState title={t('home.empty.announcements')} text={t('home.empty.announcementsText')} />}
      </section>
    ),
    materials: (
      <section key="materials" aria-labelledby="mat-h">
        <SectionHead id="mat-h" title={t('home.section.materials')} to="/materials" />
        {mat.loading ? <ListSkeleton rows={2} /> : mat.error ? <ErrorState message={mat.error} onRetry={mat.reload} /> :
          mat.data?.length ? <div className="grid gap-4 md:grid-cols-3">{mat.data.slice(0, home.counts.materials).map((m) => <MaterialCard key={m.id} m={m} />)}</div> :
            <EmptyState title={t('home.empty.materials')} />}
      </section>
    ),
    events: (
      <section key="events" aria-labelledby="ev-h">
        <SectionHead id="ev-h" title={t('home.section.events')} to="/events" />
        {ev.loading ? <ListSkeleton rows={2} /> : ev.error ? <ErrorState message={ev.error} onRetry={ev.reload} /> :
          upcoming.length ? <div className="grid gap-4 md:grid-cols-3">{upcoming.map((e) => <EventCard key={e.id} e={e} />)}</div> :
            <EmptyState title={t('home.empty.events')} text={t('home.empty.eventsText')} />}
      </section>
    ),
  };

  // Ardıcıl bölmələr eyni konteynerdə; giriş bölməsi (hero) tam enlidir və sıradakı yerini saxlayır.
  const blocks: ReactNode[] = [];
  let group: ReactNode[] = [];
  let notice = isSampleMode;
  const flush = () => {
    if (!group.length) return;
    blocks.push(<div key={`g${blocks.length}`} className="mx-auto max-w-7xl space-y-12 px-4 pt-10 sm:px-6">{group}</div>);
    group = [];
  };
  for (const sec of home.sections) {
    if (!sec.visible) continue;
    if (sec.id === 'hero') { flush(); blocks.push(hero); continue; }
    if (notice) { group.push(<SampleNotice key="sample" />); notice = false; }
    group.push(sections[sec.id]);
  }
  flush();
  return <>{blocks}</>;
}
