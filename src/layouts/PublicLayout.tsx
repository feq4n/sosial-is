import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { LayoutDashboard, LogIn, Menu, X } from 'lucide-react';
import { ADPK_NAME, Logo } from '@/components/Logo';
import { SiteFooter } from '@/components/SiteFooter';
import { ThemeToggle } from '@/components/ThemeToggle';
import { btnClass, cx } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';

const links = [
  { to: '/', label: 'Ana səhifə', end: true },
  { to: '/announcements', label: 'Elanlar' },
  { to: '/materials', label: 'Materiallar' },
  { to: '/schedule', label: 'Dərs cədvəli' },
  { to: '/events', label: 'Tədbirlər' },
  { to: '/about', label: 'İxtisaslar' },
  { to: '/staff', label: 'Şöbə əməkdaşları' },
  { to: '/contact', label: 'Əlaqə' },
];

export default function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const { pathname } = useLocation();
  const reduce = useReducedMotion();

  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    cx('rounded-lg px-3 py-2.5 text-sm font-semibold transition', isActive ? 'bg-brand-soft text-brand' : 'text-muted hover:text-ink hover:bg-surface-2');

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="skip-link">Əsas məzmuna keç</a>
      <div className="hidden border-b border-line bg-brand-dark text-brand-ink lg:block dark:bg-surface-2 dark:text-muted">
        <p className="mx-auto max-w-7xl px-6 py-1.5 text-xs font-semibold tracking-wide">{ADPK_NAME} · Sosial iş şöbəsi</p>
      </div>
      <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
          <div className="min-w-0 shrink"><Logo logoClass="size-9 sm:size-10" textClass="text-lg sm:text-xl" /></div>
          <nav aria-label="Əsas naviqasiya" className="hidden items-center gap-1 xl:flex">
            {links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className={linkCls}>{l.label}</NavLink>)}
          </nav>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            {user ? (
              <Link to="/dashboard" className={btnClass('primary', 'sm', 'whitespace-nowrap')}><LayoutDashboard className="hidden size-4 min-[420px]:block" aria-hidden />Kabinet</Link>
            ) : (
              <Link to="/login" className={btnClass('primary', 'sm', 'whitespace-nowrap')}><LogIn className="hidden size-4 min-[420px]:block" aria-hidden />Daxil ol</Link>
            )}
            <button className="grid size-11 place-items-center rounded-xl border border-line bg-surface transition hover:bg-surface-2 xl:hidden" aria-label={open ? 'Menyunu bağla' : 'Menyunu aç'} aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((o) => !o)}>
              {open ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        <AnimatePresence>
          {open && (
            <motion.nav id="mobile-nav" aria-label="Mobil naviqasiya" className="overflow-hidden border-t border-line bg-bg xl:hidden"
              initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
              <div className="grid gap-1 p-4">
                {links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => cx(linkCls({ isActive }), 'py-3 text-base')}>{l.label}</NavLink>)}
                <Link to={user ? '/dashboard' : '/login'} className={btnClass('primary', 'md', 'mt-2')}>{user ? 'Kabinet' : 'Daxil ol'}</Link>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      <main id="main" className="flex-1" tabIndex={-1}><Outlet /></main>

      <SiteFooter />
    </div>
  );
}
