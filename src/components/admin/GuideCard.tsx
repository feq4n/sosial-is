import { Link } from 'react-router-dom';
import { ArrowRight, GraduationCap } from 'lucide-react';
import { btnClass, Card } from '@/components/ui';
import { useAdminGuide } from '@/hooks/useAdminGuide';
import { GuideProgressBar } from './GuideProgressBar';

export function GuideCard() {
  const { progress, ready } = useAdminGuide();
  if (!ready || progress.total === 0 || progress.complete) return null;
  return (
    <Card className="mb-6 p-5 sm:p-6" aria-label="Admin bələdçisi">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 gap-3">
          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"><GraduationCap className="size-6" /></span>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold">Paneli öyrənin</h2>
            <p className="mt-1 text-sm text-muted">Hər admin bələdçini tam oxumalıdır. Hamısı oxunduqda bu kart ana ekrandan yığılacaq, bələdçi isə menyuda qalacaq.</p>
          </div>
        </div>
        <Link to="/admin/guide" className={btnClass('primary', 'md')}>{progress.done > 0 ? 'Oxumağa davam et' : 'Oxumağa başla'}<ArrowRight className="size-4" aria-hidden /></Link>
      </div>
      <div className="mt-4"><GuideProgressBar progress={progress} /></div>
    </Card>
  );
}
