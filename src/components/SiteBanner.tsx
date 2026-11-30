import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Megaphone } from 'lucide-react';
import { isExternalUrl, liveBanner, type BannerConfig, type FeaturesConfig } from '@/lib/siteConfig';
import { useAuth } from '@/context/AuthContext';
import { useFeatures } from '@/services/siteConfig';

const TONES = {
  brand: 'bg-brand text-brand-ink',
  warn: 'border-b border-warn-line bg-warn-soft text-warn',
  danger: 'bg-danger text-danger-ink',
} as const;

/** Göstəriləcək zolaq tarixə görə avtomatik dəyişir: ən yaxın başlama/bitmə anında yenidən qiymətləndirilir (səhifəni yeniləməyə ehtiyac yoxdur). */
function useActiveBanner(f: Pick<FeaturesConfig, 'banner' | 'bannerQueue'>): BannerConfig | null {
  const [round, tick] = useState(0);
  const all = [f.banner, ...f.bannerQueue];
  const key = all.map((b) => `${b.startsAt}|${b.endsAt}`).join(',');
  useEffect(() => {
    const now = Date.now();
    const next = key.split(/[,|]/).map((x) => (x ? Date.parse(x) : NaN)).filter((t) => Number.isFinite(t) && t > now);
    if (!next.length) return;
    // setTimeout ~24,8 gündən uzun gecikməni qəbul etmir: uzaq tarixlərdə aralıq yoxlama.
    const id = window.setTimeout(() => tick((n) => n + 1), Math.min(Math.min(...next) - now + 300, 2_000_000_000));
    return () => window.clearTimeout(id);
  }, [key, round]);
  return liveBanner(f);
}

/** Bütün ictimai səhifələrin yuxarısında admin tərəfindən idarə olunan elan zolağı (məs. “Sayt təmir olunur”). */
export function SiteBanner() {
  const features = useFeatures();
  const { maintenance } = features;
  const { role, user } = useAuth();
  const banner = useActiveBanner(features);
  if (maintenance.enabled && user && (role === 'admin' || role === 'editor')) {
    return <p role="status" className="bg-danger px-4 py-2 text-center text-sm font-semibold text-danger-ink">Texniki iş rejimi aktivdir: ziyarətçilər sayta daxil ola bilmir, siz isə adminsiniz.</p>;
  }
  if (!banner) return null;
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
