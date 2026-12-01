import type { GuideProgress } from '@/lib/adminGuide';

export function GuideProgressBar({ progress }: { progress: GuideProgress }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold">Oxunub: {progress.done} / {progress.total}</span>
        <span className="font-display text-lg font-extrabold text-brand">{progress.percent}%</span>
      </div>
      <div role="progressbar" aria-label="Bələdçi üzrə irəliləyiş" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent} className="h-2.5 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${progress.percent}%` }} />
      </div>
    </div>
  );
}
