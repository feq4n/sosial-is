import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronRight, Ellipsis, LogOut, X } from 'lucide-react';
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

export interface NavItem { to: string; label: string; icon: ReactNode; end?: boolean; badge?: number }

const BOTTOM_COUNT = 4;

const matches = (item: NavItem, pathname: string) => (item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`));

export default function AppShell({ items, title, extra }: { items: NavItem[]; title: string; extra?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { profile, user, role, logout } = useAuth();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const reduce = useReducedMotion();
  usePushSync();
  useTabBadge(items.reduce((sum, i) => sum + (i.badge ?? 0), 0));
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);

  const name = profile ? `${profile.firstName} ${profile.lastName}` : user?.email ?? '';
  const initial = (name.trim().charAt(0) || '?').toUpperCase();
  const current = useMemo(() => [...items].filter((i) => matches(i, pathname)).sort((a, b) => b.to.length - a.to.length)[0], [items, pathname]);
  const bottomItems = items.slice(0, BOTTOM_COUNT);
  const moreItems = items.slice(BOTTOM_COUNT);
  const moreBadge = moreItems.reduce((sum, i) => sum + (i.badge ?? 0), 0);
  const moreActive = moreItems.some((i) => matches(i, pathname));

  // Çıxışda bu cihazın push abunəsi hesabdan silinir: ortaq cihazda növbəti şəxs əvvəlkinin bildirişini almasın.
  const out = async () => {
    try { const endpoint = await disablePush(); if (endpoint) await deletePushSubscription(endpoint); } catch { /* çıxışı əngəlləmir */ }
    await logout(); nav('/');
  };

  const reveal = 'opacity-0 transition-opacity duration-150 group-hover/rail:opacity-100 group-focus-within/rail:opacity-100';

  return (
    <div className="studio min-h-dvh bg-bg text-ink">
      <a href="#main" className="skip-link">Əsas məzmuna keç</a>
      <LiveNotifier />

      <aside aria-label="Yan panel" className="group/rail fixed inset-y-0 left-0 z-40 hidden w-14 flex-col border-r border-line bg-surface transition-[width] duration-200 hover:w-60 hover:shadow-pop focus-within:w-60 focus-within:shadow-pop lg:flex">
        <div className="flex h-12 shrink-0 items-center gap-3 overflow-hidden border-b border-line px-3">
          <Link to="/" aria-label="İctimai sayta qayıt" className="shrink-0 rounded-full"><AdpkLogo className="size-8" /></Link>
          <span className={cx('truncate text-sm font-bold', reveal)}>{title}</span>
        </div>

        <nav aria-label={title} className="flex-1 overflow-y-auto overflow-x-hidden p-2">
          <ul className="grid gap-0.5">
            {items.map((i) => (
              <li key={i.to}>
                <NavLink to={i.to} end={i.end} title={i.label}
                  className={({ isActive }) => cx('relative flex h-10 items-center gap-3 rounded-md px-2.5 text-sm font-semibold transition', isActive ? 'bg-surface-2 text-ink before:absolute before:inset-y-2 before:-left-2 before:w-0.5 before:rounded-full before:bg-brand' : 'text-muted hover:bg-surface-2 hover:text-ink')}>
                  {({ isActive }) => (
                    <>
                      <span aria-hidden className={cx('relative grid size-5 shrink-0 place-items-center', isActive && 'text-brand')}>
                        {i.icon}
                        {!!i.badge && <span className="absolute -right-1 -top-1 size-2 rounded-full bg-accent ring-2 ring-surface group-hover/rail:hidden group-focus-within/rail:hidden" />}
                      </span>
                      <span className={cx('flex-1 whitespace-nowrap', reveal)}>{i.label}</span>
                      {!!i.badge && <span className={cx('rounded-full bg-accent px-1.5 text-xs font-bold text-brand-ink', reveal)} aria-label={`${i.badge} oxunmamış`}>{i.badge}</span>}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="grid gap-1 border-t border-line p-2">
          {extra}
          <div className="flex h-10 items-center gap-3 overflow-hidden rounded-md px-1.5" title={`${name} · ${roleLabels[role]}`}>
            <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand">{initial}</span>
            <span className={cx('min-w-0 flex-1 leading-tight', reveal)}>
              <span className="block truncate text-sm font-bold">{name}</span>
              <span className="block truncate text-xs text-muted">{roleLabels[role]}</span>
            </span>
          </div>
          <button onClick={out} title="Çıxış" className="flex h-10 items-center gap-3 rounded-md px-2.5 text-sm font-semibold text-muted transition hover:bg-surface-2 hover:text-ink">
            <LogOut className="size-5 shrink-0" aria-hidden />
            <span className={cx('whitespace-nowrap', reveal)}>Çıxış</span>
          </button>
        </div>
      </aside>

      <div className="min-w-0 lg:pl-14">
        <header className="sticky top-0 z-30 flex h-12 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur sm:px-6">
          <Link to="/" aria-label="İctimai sayta qayıt" className="shrink-0 lg:hidden"><AdpkLogo className="size-7" /></Link>
          <nav aria-label="Yol" className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
            <span className="hidden truncate text-muted sm:inline">{title}</span>
            {current && <ChevronRight className="hidden size-4 shrink-0 text-muted sm:block" aria-hidden />}
            {current && <span className="truncate font-semibold" aria-current="page">{current.label}</span>}
          </nav>
          <Link to="/" className="hidden h-9 items-center rounded-md px-3 text-sm font-semibold text-muted transition hover:bg-surface-2 hover:text-ink md:inline-flex">İctimai sayta qayıt</Link>
          <ThemeToggle />
        </header>

        <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-6 pb-28 sm:px-6 lg:pb-10">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={pathname} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <nav aria-label="Aşağı menyu" className="studio-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <ul className="grid grid-cols-5">
          {bottomItems.map((i) => (
            <li key={i.to}>
              <NavLink to={i.to} end={i.end}
                className={({ isActive }) => cx('relative flex h-14 w-full flex-col items-center justify-center gap-0.5 px-1 text-[0.7rem] font-semibold transition', isActive ? 'text-brand before:absolute before:inset-x-4 before:top-0 before:h-0.5 before:rounded-full before:bg-brand' : 'text-muted active:bg-surface-2')}>
                <span aria-hidden className="relative">
                  {i.icon}
                  {!!i.badge && <span className="absolute -right-1.5 -top-1 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[0.6rem] font-bold leading-4 text-brand-ink">{i.badge}</span>}
                </span>
                <span className="w-full truncate text-center">{i.label}</span>
              </NavLink>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}
              className={cx('relative flex h-14 w-full flex-col items-center justify-center gap-0.5 px-1 text-[0.7rem] font-semibold transition', moreActive ? 'text-brand' : 'text-muted active:bg-surface-2')}>
              <span aria-hidden className="relative">
                <Ellipsis className="size-5" />
                {moreBadge > 0 && <span className="absolute -right-1 -top-1 size-2 rounded-full bg-accent" />}
              </span>
              <span>Menyu</span>
            </button>
          </li>
        </ul>
      </nav>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div className="absolute inset-0 bg-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.div role="dialog" aria-modal="true" aria-label={title}
              className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-line bg-surface pb-[max(1rem,env(safe-area-inset-bottom))] shadow-pop"
              initial={reduce ? false : { y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ duration: 0.22 }}>
              <div className="sticky top-0 flex h-14 items-center justify-between border-b border-line bg-surface px-4">
                <p className="text-sm font-bold">{title}</p>
                <button type="button" className="-mr-2 grid size-11 place-items-center rounded-md text-muted hover:bg-surface-2" aria-label="Menyunu bağla" onClick={() => setOpen(false)}><X className="size-5" /></button>
              </div>
              <ul className="grid gap-0.5 p-2">
                {items.map((i) => (
                  <li key={i.to}>
                    <NavLink to={i.to} end={i.end}
                      className={({ isActive }) => cx('flex min-h-12 items-center gap-3 rounded-md px-3 text-sm font-semibold transition', isActive ? 'bg-surface-2 text-brand' : 'text-ink hover:bg-surface-2')}>
                      <span aria-hidden className="shrink-0">{i.icon}</span>
                      <span className="flex-1">{i.label}</span>
                      {!!i.badge && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-brand-ink" aria-label={`${i.badge} oxunmamış`}>{i.badge}</span>}
                    </NavLink>
                  </li>
                ))}
              </ul>
              <div className="mx-2 mt-1 grid gap-1 border-t border-line pt-3">
                {extra}
                <div className="flex items-center gap-3 px-3 py-1">
                  <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand">{initial}</span>
                  <div className="min-w-0"><p className="truncate text-sm font-bold">{name}</p><p className="text-xs text-muted">{roleLabels[role]}</p></div>
                </div>
                <button onClick={out} className="flex min-h-12 items-center gap-3 rounded-md px-3 text-sm font-semibold text-muted hover:bg-surface-2 hover:text-ink"><LogOut className="size-5" aria-hidden />Çıxış</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
