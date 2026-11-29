import { Link } from 'react-router-dom';
import { Megaphone } from 'lucide-react';
import { isExternalUrl } from '@/lib/siteConfig';
import { useAuth } from '@/context/AuthContext';
import { useFeatures } from '@/services/siteConfig';

const TONES = {
  brand: 'bg-brand text-brand-ink',
  warn: 'border-b border-warn-line bg-warn-soft text-warn',
  danger: 'bg-danger text-danger-ink',
} as const;

/** Bütün ictimai səhifələrin yuxarısında admin tərəfindən idarə olunan elan zolağı (məs. “Sayt təmir olunur”). */
export function SiteBanner() {
  const { banner, maintenance } = useFeatures();
  const { role, user } = useAuth();
  if (maintenance.enabled && user && (role === 'admin' || role === 'editor')) {
    return <p role="status" className="bg-danger px-4 py-2 text-center text-sm font-semibold text-danger-ink">Texniki iş rejimi aktivdir: ziyarətçilər sayta daxil ola bilmir, siz isə adminsiniz.</p>;
  }
  if (!banner.enabled || !banner.text) return null;
  const inner = <><Megaphone className="size-4 shrink-0" aria-hidden /><span>{banner.text}</span></>;
  const cls = 'mx-auto flex max-w-7xl items-center justify-center gap-2 px-4 py-2 text-center text-sm font-semibold';
  return (
    <div role="region" aria-label="Elan" className={TONES[banner.tone]}>
      {!banner.url ? <p className={cls}>{inner}</p>
        : isExternalUrl(banner.url) ? <a className={`${cls} underline-offset-2 hover:underline`} href={banner.url} target="_blank" rel="noopener noreferrer">{inner}</a>
        : <Link className={`${cls} underline-offset-2 hover:underline`} to={banner.url}>{inner}</Link>}
    </div>
  );
}
