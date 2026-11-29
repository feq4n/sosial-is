import { Link } from 'react-router-dom';
import { useSiteSettings } from '@/services/site';
import { useBranding } from '@/services/siteConfig';
import { ADPK_DEFAULT_NAME } from '@/lib/siteConfig';

/** Standart qurum adı. Admin brend tənzimləməsində dəyişdirilə bilər: komponentlərdə `useBranding().orgName` istifadə edin. */
export const ADPK_NAME = ADPK_DEFAULT_NAME;

/** Qurum loqosu: standart olaraq rəsmi profil loqosu (public/logo-profile.png), admin başqa şəkil yükləyə, formasını seçə və ya gizlədə bilər. */
export function AdpkLogo({ className = 'size-10' }: { className?: string }) {
  const { logoUrl, logoShape, orgName } = useBranding();
  if (logoShape === 'none') return null;
  const shape = logoShape === 'square' ? 'rounded-xl' : 'rounded-full';
  return (
    <img src={logoUrl || '/logo-profile.png'} alt={`${orgName} loqosu`} {...(logoUrl ? {} : { width: 447, height: 447 })} decoding="async"
      className={`shrink-0 ${shape} bg-white object-contain ring-1 ring-line ${className}`} />
  );
}

export function Logo({ to = '/', logoClass = 'size-10', textClass = 'text-xl' }: { to?: string; logoClass?: string; textClass?: string }) {
  const { siteName } = useSiteSettings();
  const { showSiteName, logoShape } = useBranding();
  // Nə loqo, nə ad göstərilirsə keçid boş qalmasın: ad məcburən görünür.
  const showName = showSiteName || logoShape === 'none';
  return (
    <Link to={to} className="inline-flex min-w-0 items-center gap-2.5" aria-label={`${siteName} — ana səhifə`}>
      <AdpkLogo className={logoClass} />
      {showName && <span className={`truncate font-display font-extrabold tracking-tight ${textClass}`}>{siteName}</span>}
    </Link>
  );
}
