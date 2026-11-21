import { useState } from 'react';
import { Send } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { useRealtime } from '@/hooks/useRealtime';
import { useSeo } from '@/hooks/useSeo';
import { Button, ButtonLink, Card, EmptyState, ErrorState, ListSkeleton, PageHeader } from '@/components/ui';
import { StaffMessageDialog, StaffMessageStatusBadge } from '@/components/StaffMessageViews';
import { listSentMessages } from '@/services/staffMessages';
import { fromRow } from '@/services/db';
import { formatDateTime } from '@/utils/format';
import type { StaffMessage } from '@/types';

/** Tələbənin göndərdiyi mesajlar. Yalnız oxumaq olar: redaktə, silmə və yönləndirmə yoxdur. */
export default function SentMessages() {
  useSeo('Göndərdiyim mesajlar', undefined, { noindex: true });
  const { user } = useAuth();
  const { data, loading, error, reload, refresh, setData } = useAsync(() => (user ? listSentMessages(user.uid) : Promise.resolve([] as StaffMessage[])), [user?.uid]);
  const [open, setOpen] = useState<StaffMessage | null>(null);

  // Əməkdaş mesajı açan kimi «Göndərildi» → «Oxundu» səhifə yenilənmədən dəyişir.
  useRealtime<Record<string, unknown>>({ table: 'staff_messages', filter: user ? `sender_id=eq.${user.uid}` : undefined, enabled: !!user }, (c) => {
    if (c.eventType === 'DELETE') { const id = String(c.old.id ?? ''); setData((p) => (p ?? []).filter((m) => m.id !== id)); setOpen((cur) => (cur?.id === id ? null : cur)); return; }
    const m = fromRow<StaffMessage>(c.new, ['createdAt', 'readAt']);
    setData((p) => {
      const prev = p ?? [];
      return prev.some((x) => x.id === m.id) ? prev.map((x) => (x.id === m.id ? { ...x, ...m } : x)) : [m, ...prev];
    });
    setOpen((cur) => (cur?.id === m.id ? { ...cur, ...m } : cur));
  }, refresh);

  return (
    <>
      <PageHeader title="Göndərdiyim mesajlar" text="Şöbə əməkdaşlarına göndərdiyiniz müraciətlər və onların oxunma vəziyyəti." />
      {loading ? <ListSkeleton rows={3} /> : error ? <ErrorState message={error} onRetry={reload} /> :
        data?.length ? (
          <ul className="grid gap-3">
            {data.map((m) => (
              <li key={m.id}>
                <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center" data-testid={`sent-${m.id}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <StaffMessageStatusBadge status={m.status} />
                      <time dateTime={m.createdAt}>{formatDateTime(m.createdAt)}</time>
                    </div>
                    <p className="mt-1 break-words font-bold">{m.subject}</p>
                    <p className="break-words text-sm text-muted">Kimə: {m.recipientName}</p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => setOpen(m)} aria-label={`Mesajı aç: ${m.subject}`}>Mesajı aç</Button>
                </Card>
              </li>
            ))}
          </ul>
        ) : <EmptyState icon={<Send className="size-7" aria-hidden />} title="Hələ mesaj göndərməmisiniz" text="Şöbə əməkdaşları səhifəsində əməkdaşın kartındakı «Mesaj göndər» düyməsindən istifadə edin."
            action={<ButtonLink to="/staff">Əməkdaşlara bax</ButtonLink>} />}
      <StaffMessageDialog message={open} perspective="sender" viewerId={user?.uid} onClose={() => setOpen(null)} />
    </>
  );
}
