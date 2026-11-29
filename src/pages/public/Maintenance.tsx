import { Link } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { SocialLinks } from '@/components/SocialLinks';
import { useSeo } from '@/hooks/useSeo';
import { useFeatures } from '@/services/siteConfig';

/** Texniki iş rejimində ziyarətçilərə göstərilən səhifə. Giriş keçidi qalır ki, adminlər daxil ola bilsin. */
export default function Maintenance() {
  const { maintenance } = useFeatures();
  useSeo('Texniki işlər', undefined, { noindex: true });
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10 text-center">
      <div className="grid max-w-lg justify-items-center gap-5">
        <Logo logoClass="size-14" textClass="text-2xl" />
        <span className="grid size-16 place-items-center rounded-2xl bg-warn-soft text-warn"><Wrench className="size-8" aria-hidden /></span>
        <h1 className="text-2xl font-extrabold sm:text-3xl">{maintenance.title}</h1>
        <p className="text-muted">{maintenance.message}</p>
        <SocialLinks className="justify-center" />
        <Link to="/login" className="text-sm font-semibold text-muted hover:text-brand hover:underline">Administrator girişi</Link>
      </div>
    </main>
  );
}
