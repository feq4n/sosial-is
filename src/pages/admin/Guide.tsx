import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ChevronDown, RotateCcw } from 'lucide-react';
import { Badge, Button, Card, PageHeader, cx } from '@/components/ui';
import { GuideProgressBar } from '@/components/admin/GuideProgressBar';
import { useAdminGuide } from '@/hooks/useAdminGuide';
import { useSeo } from '@/hooks/useSeo';

export default function AdminGuide() {
  useSeo('Admin bələdçisi', undefined, { noindex: true });
  const { steps, read, progress, markRead, unmarkRead, reset } = useAdminGuide();
  const [open, setOpen] = useState<string | null>(null);
  const firstUnread = steps.find((s) => !read.has(s.id))?.id ?? null;

  useEffect(() => { setOpen((cur) => cur ?? firstUnread); }, [firstUnread]);

  const finish = (id: string) => {
    markRead(id);
    const idx = steps.findIndex((s) => s.id === id);
    const next = steps.slice(idx + 1).find((s) => !read.has(s.id)) ?? steps.find((s) => s.id !== id && !read.has(s.id));
    setOpen(next ? next.id : null);
  };

  return (
    <>
      <PageHeader
        title="Admin bələdçisi"
        text="Panelin bütün bölmələrinin qısa izahı. Hər bölməni oxuyub “Oxudum” düyməsini basın. Hamısı oxunduqdan sonra bələdçi ana ekrandan yığılır, amma menyuda qalır."
        actions={progress.done > 0 && <Button variant="ghost" size="sm" onClick={() => { if (window.confirm('Bələdçidəki irəliləyiş sıfırlansın?')) reset(); }}><RotateCcw className="size-4" aria-hidden />Yenidən başla</Button>}
      />

      <Card className="mb-6 p-5">
        <GuideProgressBar progress={progress} />
        {progress.complete && (
          <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-success" role="status">
            <CheckCircle2 className="size-5" aria-hidden />Hamısı oxunub. Bələdçi artıq ana ekranda göstərilmir, bu səhifəyə menyudan istənilən vaxt qayıda bilərsiniz.
          </p>
        )}
      </Card>

      <ol className="grid gap-3">
        {steps.map((s, i) => {
          const isRead = read.has(s.id);
          const isOpen = open === s.id;
          const panelId = `guide-${s.id}`;
          return (
            <li key={s.id}>
              <Card className={cx('overflow-hidden', isRead && 'border-success/40')}>
                <button type="button" onClick={() => setOpen(isOpen ? null : s.id)} aria-expanded={isOpen} aria-controls={panelId}
                  className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-surface-2 sm:p-5">
                  <span aria-hidden className={cx('grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold', isRead ? 'bg-success-soft text-success' : 'bg-brand-soft text-brand')}>
                    {isRead ? <CheckCircle2 className="size-5" /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{s.title}</span>
                    <span className="block text-sm text-muted">{s.summary}</span>
                  </span>
                  {isRead && <Badge tone="success">Oxunub</Badge>}
                  <ChevronDown className={cx('size-5 shrink-0 text-muted transition', isOpen && 'rotate-180')} aria-hidden />
                </button>
                {isOpen && (
                  <div id={panelId} role="region" aria-label={s.title} className="grid gap-4 border-t border-line p-4 sm:p-5">
                    <ul className="grid gap-2.5">
                      {s.points.map((p) => (
                        <li key={p} className="flex gap-2.5 text-[0.95rem] leading-relaxed"><span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" />{p}</li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap items-center gap-2">
                      {isRead
                        ? <Button size="sm" variant="secondary" onClick={() => unmarkRead(s.id)}>Oxunmamış et</Button>
                        : <Button size="sm" onClick={() => finish(s.id)}><CheckCircle2 className="size-4" aria-hidden />Oxudum</Button>}
                      {s.to && <Link to={s.to} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-brand transition hover:bg-brand-soft">Bölməyə keç<ArrowRight className="size-4" aria-hidden /></Link>}
                    </div>
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ol>
    </>
  );
}
