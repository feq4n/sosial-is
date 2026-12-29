import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { ChevronRight, Ellipsis, LogOut } from 'lucide-react';
import { LiveNotifier } from '@/components/LiveNotifier';
import { AdpkLogo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { cx } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { usePushSync } from '@/hooks/usePushSync';
import { useTabBadge } from '@/hooks/useTabBadge';
import { disablePush } from '@/lib/push';
import { deletePushSubscription } from '@/services/notifications';
import { roleLabels } from '@/utils/labels';
import { useText } from '@/services/siteConfig';

export interface NavItem { to: string; label: string; icon: ReactNode; end?: boolean; badge?: number }

// Dock-da görünən element sayı: dar ekranda 4, geniş ekranda 6. Qalanlar "daha çox" panelində.
const DOCK_NARROW = 4;
const DOCK_WIDE = 6;

const matches = (item: NavItem, pathname: string) => (item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`));

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

const tabCls = 'flex min-h-12 w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition active:scale-95 sm:w-20';
const pill = (on: boolean) => cx('relative grid h-7 w-12 place-items-center rounded-full transition-colors', on && 'bg-brand-soft');

export default function AppShell({ items, title, extra }: { items: NavItem[]; title: string; extra?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { profile, user, role, logout } = useAuth();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const reduce = useReducedMotion();
  const t = useText();
  const wide = useMediaQuery('(min-width: 640px)');
  usePushSync();
  useTabBadge(items.reduce((sum, i) => sum + (i.badge ?? 0), 0));
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const name = profile ? `${profile.firstName} ${profile.lastName}` : user?.email ?? '';
  const initial = (name.trim().charAt(0) || '?').toUpperCase();
  const current = useMemo(() => [...items].filter((i) => matches(i, pathname)).sort((a, b) => b.to.length - a.to.length)[0], [items, pathname]);
  const dockCount = wide ? DOCK_WIDE : DOCK_NARROW;
  const dockItems = items.slice(0, dockCount);
  const moreItems = items.slice(dockCount);
  const moreBadge = moreItems.reduce((sum, i) => sum + (i.badge ?? 0), 0);
  const moreActive = moreItems.some((i) => matches(i, pathname));

  // Çıxışda bu cihazın push abunəsi hesabdan silinir: ortaq cihazda növbəti şəxs əvvəlkinin bildirişini almasın.
  const out = async () => {
    try { const endpoint = await disablePush(); if (endpoint) await deletePushSubscription(endpoint); } catch { /* çıxışı əngəlləmir */ }
    await logout(); nav('/');
  };

  return (
    <div className="studio min-h-dvh bg-bg text-ink">
      <a href="#main" className="skip-link">Əsas məzmuna keç</a>
      <LiveNotifier />

      <header className="sticky top-0 z-30 flex h-12 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur sm:px-6">
        <Link to="/" aria-label={t('shell.back')} className="shrink-0"><AdpkLogo className="size-7" /></Link>
        <nav aria-label="Yol" className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
          <span className="hidden truncate text-muted sm:inline">{title}</span>
          {current && <ChevronRight className="hidden size-4 shrink-0 text-muted sm:block" aria-hidden />}
          {current && <span className="truncate font-semibold" aria-current="page">{current.label}</span>}
        </nav>
        <Link to="/" className="hidden h-9 items-center rounded-md px-3 text-sm font-semibold text-muted transition hover:bg-surface-2 hover:text-ink md:inline-flex">{t('shell.back')}</Link>
        <ThemeToggle />
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-6 pb-32 sm:px-6">
        <AnimatePresence mode="wait" initial={false}>
          <m.div key={pathname} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
            <Outlet />
          </m.div>
        </AnimatePresence>
      </main>

      {/* Alt naviqasiya: telefonda tam en, geniş ekranda ortada panel */}
      <nav aria-label={title} className="studio-bottom-nav pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center sm:bottom-4 sm:px-4">
        <ul className="pointer-events-auto flex w-full items-stretch rounded-t-2xl border-t border-line bg-surface/95 px-1 pt-1.5 pb-[max(.375rem,env(safe-area-inset-bottom))] shadow-pop backdrop-blur-md sm:w-auto sm:gap-1 sm:rounded-2xl sm:border sm:p-1.5">
          {dockItems.map((i) => (
            <li key={i.to} className="min-w-0 flex-1 sm:flex-none">
              <NavLink to={i.to} end={i.end} aria-label={i.label} className={({ isActive }) => cx(tabCls, isActive ? 'text-brand' : 'text-muted hover:text-ink')}>
                {({ isActive }) => (<>
                  <span aria-hidden className={pill(isActive)}>
                    {i.icon}
                    {!!i.badge && <span className="absolute -top-1 right-0 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[0.6rem] font-bold leading-4 text-brand-ink ring-2 ring-surface">{i.badge}</span>}
                  </span>
                  <span aria-hidden className="max-w-full truncate px-0.5">{i.label}</span>
                </>)}
              </NavLink>
            </li>
          ))}
          <li className="min-w-0 flex-1 sm:flex-none">
            <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open} aria-label={t('shell.menu')}
              className={cx(tabCls, open || moreActive ? 'text-brand' : 'text-muted hover:text-ink')}>
              <span aria-hidden className={pill(open || moreActive)}>
                <Ellipsis className="size-5" />
                {moreBadge > 0 && <span className="absolute -top-0.5 right-2 size-2.5 rounded-full bg-accent ring-2 ring-surface" />}
              </span>
              <span aria-hidden>Daha çox</span>
            </button>
          </li>
        </ul>
      </nav>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50">
            <m.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <m.div role="dialog" aria-label={title}
              className="absolute bottom-[calc(max(1rem,env(safe-area-inset-bottom))+5.25rem)] left-1/2 max-h-[70dvh] w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 overflow-y-auto rounded-3xl border border-line bg-surface p-2 shadow-pop"
              initial={reduce ? false : { opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.97 }} transition={{ duration: 0.18 }}>
              {moreItems.length > 0 && (
                <ul className="grid gap-0.5 border-b border-line pb-2">
                  {moreItems.map((i) => (
                    <li key={i.to}>
                      <NavLink to={i.to} end={i.end}
                        className={({ isActive }) => cx('flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition', isActive ? 'bg-brand-soft text-brand' : 'text-ink hover:bg-surface-2')}>
                        <span aria-hidden className="shrink-0">{i.icon}</span>
                        <span className="flex-1">{i.label}</span>
                        {!!i.badge && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-brand-ink" aria-label={`${i.badge} oxunmamış`}>{i.badge}</span>}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              )}
              <div className="grid gap-1 pt-2">
                {extra}
                <div className="flex items-center gap-3 px-3 py-1">
                  <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand">{initial}</span>
                  <div className="min-w-0"><p className="truncate text-sm font-bold">{name}</p><p className="text-xs text-muted">{roleLabels[role]}</p></div>
                </div>
                <button onClick={out} className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-muted transition hover:bg-surface-2 hover:text-ink"><LogOut className="size-5" aria-hidden />Çıxış</button>
              </div>
            </m.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
