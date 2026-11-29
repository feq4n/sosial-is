import { Link } from 'react-router-dom';
import { ExternalLink, Mail, MapPin, Phone } from 'lucide-react';
import { AdpkLogo, Logo } from '@/components/Logo';
import { DEVELOPER } from '@/config/site';
import { useContactInfo, useFooterLinks, useSiteSettings } from '@/services/site';
import { SocialLinks } from '@/components/SocialLinks';
import { useBranding, useFeatures, useText } from '@/services/siteConfig';

const linkCls = 'inline-flex min-h-9 items-center gap-1 transition hover:text-brand hover:underline';

export function SiteFooter() {
  const s = useSiteSettings();
  const links = useFooterLinks();
  const c = useContactInfo();
  const hasContact = Boolean(c.email || c.phone || c.address);
  const t = useText();
  const { orgName } = useBranding();
  const { footerInstitutionCard } = useFeatures();
  return (
    <footer className="mt-16 border-t-4 border-t-brand border-b-0 bg-surface-2">
      <div className={`mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 ${hasContact ? 'lg:grid-cols-[1.4fr_1.2fr_1fr]' : 'lg:grid-cols-[1.4fr_1.6fr]'}`}>
        <div>
          <Logo />
          {s.footerText && <p className="mt-4 max-w-sm text-sm text-muted">{s.footerText}</p>}
          <SocialLinks className="mt-4 max-w-sm" />
          {footerInstitutionCard && (
            <div className="mt-5 flex max-w-sm items-center gap-3 rounded-2xl border border-line bg-surface p-3">
              <AdpkLogo className="size-14" />
              <p className="text-sm font-semibold leading-snug text-brand-dark dark:text-brand">{orgName}</p>
            </div>
          )}
        </div>

        <nav aria-label="Alt naviqasiya">
          <h2 className="eyebrow">{t('footer.links')}</h2>
          <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-0.5 text-sm text-muted">
            {links.map((l) => (
              <li key={l.id}>
                {l.url.startsWith('/')
                  ? <Link className={linkCls} to={l.url}>{l.label}</Link>
                  : <a className={linkCls} href={l.url} target="_blank" rel="noopener noreferrer">{l.label}<ExternalLink className="size-3" aria-hidden /></a>}
              </li>
            ))}
          </ul>
        </nav>

        {hasContact && <div>
          <h2 className="eyebrow">{t('footer.contact')}</h2>
          <ul className="mt-3 grid gap-2.5 text-sm text-muted">
            {c.email && <li className="flex items-center gap-2"><Mail className="size-4 shrink-0 text-brand" aria-hidden /><a className={`${linkCls} break-all`} href={`mailto:${c.email}`}>{c.email}</a></li>}
            {c.phone && <li className="flex items-center gap-2"><Phone className="size-4 shrink-0 text-brand" aria-hidden /><a className={linkCls} href={`tel:${c.phone.replace(/\s/g, '')}`}>{c.phone}</a></li>}
            {c.address && <li className="flex items-center gap-2"><MapPin className="size-4 shrink-0 text-brand" aria-hidden /><span>{c.address}</span></li>}
          </ul>
        </div>}
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 pb-24 pt-5 text-center text-xs text-muted sm:flex-row sm:px-6 sm:py-5 sm:text-left">
          <p>© {new Date().getFullYear()} {s.siteName} · {orgName}</p>
          <p>
            {DEVELOPER.label}{' '}
            <a href={DEVELOPER.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand hover:underline">{DEVELOPER.name}</a>
          </p>
        </div>
      </div>
    </footer>
  );
}
