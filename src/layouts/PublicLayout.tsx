import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { LayoutDashboard, LogIn, Menu, X } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { SiteBanner } from '@/components/SiteBanner';
import { SiteFooter } from '@/components/SiteFooter';
import { ThemeToggle } from '@/components/ThemeToggle';
import { btnClass, cx } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { isExternalUrl } from '@/lib/siteConfig';
import { useBranding, useFeatures, useNavItems, useText } from '@/services/siteConfig';

export default function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const { pathname } = useLocation();
  const reduce = useReducedMotion();
  const t = useText();
  const features = useFeatures();
  const { topStripText } = useBranding();
  const links = useNavItems().filter((l) => l.visible);

  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    cx('rounded-lg px-3 py-2.5 text-sm font-semibold transition', isActive ? 'bg-brand-soft text-brand' : 'text-muted hover:text-ink hover:bg-surface-2');

  /** Daxili keçid NavLink, https:// keçid isə yeni pəncərədə açılan adi link kimi göstərilir. */
  const renderLink = (l: (typeof links)[number], cls: (a: { isActive: boolean }) => string) => (isExternalUrl(l.to)
    ? <a key={l.id} href={l.to} target="_blank" rel="noopener noreferrer" className={cls({ isActive: false })}>{l.label}</a>
    : <NavLink key={l.id} to={l.to} end={l.to === '/'} className={cls}>{l.label}</NavLink>);

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="skip-link">{t('layout.skip')}</a>
      <SiteBanner />
      {features.topStrip && (
        <div className="hidden border-b border-line bg-brand-dark text-brand-ink lg:block dark:bg-surface-2 dark:text-muted">
          <p className="mx-auto max-w-7xl px-6 py-1.5 text-xs font-semibold tracking-wide">{topStripText}</p>
        </div>
      )}
      <header className={cx('top-0 z-40 border-b border-line bg-bg/90 backdrop-blur', features.stickyHeader ? 'sticky' : 'relative')}>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
          <div className="min-w-0 shrink"><Logo logoClass="size-8 min-[400px]:size-9 sm:size-10" textClass="text-base max-[359px]:whitespace-normal max-[359px]:leading-tight min-[400px]:text-lg sm:text-xl" /></div>
          <nav aria-label="Əsas naviqasiya" className="hidden items-center gap-1 xl:flex">
            {links.map((l) => renderLink(l, linkCls))}
          </nav>
          <div className="flex shrink-0 items-center gap-1 min-[400px]:gap-1.5 sm:gap-2 max-[399px]:[&>button]:size-10">
            <ThemeToggle />
            {user ? (
              <Link to="/dashboard" className={btnClass('primary', 'sm', 'whitespace-nowrap')}><LayoutDashboard className="hidden size-4 min-[420px]:block" aria-hidden />{t('layout.cabinet')}</Link>
            ) : (
              <Link to="/login" className={btnClass('primary', 'sm', 'whitespace-nowrap')}><LogIn className="hidden size-4 min-[420px]:block" aria-hidden />{t('layout.login')}</Link>
            )}
            <button className="grid size-11 place-items-center rounded-xl border border-line bg-surface transition hover:bg-surface-2 xl:hidden" aria-label={open ? 'Menyunu bağla' : 'Menyunu aç'} aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((o) => !o)}>
              {open ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        <AnimatePresence>
          {open && (
            <m.nav id="mobile-nav" aria-label="Mobil naviqasiya" className="overflow-hidden border-t border-line bg-bg xl:hidden"
              initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
              <div className="grid gap-1 p-4">
                {links.map((l) => renderLink(l, ({ isActive }) => cx(linkCls({ isActive }), 'py-3 text-base')))}
                <Link to={user ? '/dashboard' : '/login'} className={btnClass('primary', 'md', 'mt-2')}>{user ? t('layout.cabinet') : t('layout.login')}</Link>
              </div>
            </m.nav>
          )}
        </AnimatePresence>
      </header>

      <main id="main" className="flex-1" tabIndex={-1}><Outlet /></main>

      <SiteFooter />
    </div>
  );
}
