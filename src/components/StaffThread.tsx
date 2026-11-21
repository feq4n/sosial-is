import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCheck } from 'lucide-react';
import { Button, TextArea, cx } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { useAsync } from '@/hooks/useAsync';
import { useRealtime } from '@/hooks/useRealtime';
import { REPLY_MAX, listReplies, markRepliesRead, replyFromRow, sendReply } from '@/services/staffMessages';
import { friendlyError } from '@/utils/errors';
import { formatDateTime } from '@/utils/format';
import type { StaffMessage, StaffReply } from '@/types';

/** Öz cavabının vəziyyəti: bir tik = göndərildi, iki tik = qarşı tərəf oxudu. */
export function ReplyStatus({ readAt }: { readAt?: string }) {
  return readAt
    ? <span className="inline-flex items-center gap-1 text-success" data-testid="reply-status"><CheckCheck className="size-3.5" aria-hidden />Oxundu</span>
    : <span className="inline-flex items-center gap-1" data-testid="reply-status"><Check className="size-3.5" aria-hidden />Göndərildi</span>;
}

const mergeReply = (list: StaffReply[] | undefined, r: StaffReply) => {
  const prev = list ?? [];
  const i = prev.findIndex((x) => x.id === r.id);
  if (i === -1) return [...prev, r].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const next = [...prev];
  next[i] = { ...prev[i], ...r };
  return next;
};

/** Mesajın cavab zənciri: yeni cavablar və «Oxundu» vəziyyəti səhifə yenilənmədən görünür. */
export function StaffThread({ message, viewerId }: { message: StaffMessage; viewerId: string }) {
  const toast = useToast();
  const { data, setData, refresh } = useAsync(() => listReplies(message.id), [message.id]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const canReply = !!message.senderId;

  useRealtime<Record<string, unknown>>({ table: 'staff_message_replies', filter: `message_id=eq.${message.id}` }, (c) => {
    if (c.eventType === 'DELETE') { const id = String(c.old.id ?? ''); if (id) setData((p) => (p ?? []).filter((r) => r.id !== id)); return; }
    setData((p) => mergeReply(p, replyFromRow(c.new)));
  }, refresh);

  // Qarşı tərəfin oxunmamış cavabları göründüyü anda oxundu işarələnir (göndərən dərhal «Oxundu» görür).
  const hasUnreadFromOthers = useMemo(() => !!data?.some((r) => r.authorId !== viewerId && !r.readAt), [data, viewerId]);
  useEffect(() => {
    if (!hasUnreadFromOthers) return;
    let alive = true;
    markRepliesRead(message.id)
      .then(() => { if (alive) { const now = new Date().toISOString(); setData((p) => (p ?? []).map((r) => (r.authorId !== viewerId && !r.readAt ? { ...r, readAt: now } : r))); } })
      .catch(() => {});
    return () => { alive = false; };
  }, [hasUnreadFromOthers, message.id, viewerId, setData]);

  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'nearest' }); }, [data?.length]);

  const submit = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    try {
      const r = await sendReply(message.id, body);
      setData((p) => mergeReply(p, r));
      setText('');
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Cavablar" className="grid gap-3" data-testid="staff-thread">
      {!!data?.length && (
        <ul className="grid gap-2">
          {data.map((r) => {
            const mine = r.authorId === viewerId;
            return (
              <li key={r.id} className={cx('flex', mine ? 'justify-end' : 'justify-start')} data-testid={`reply-${r.id}`}>
                <div className={cx('max-w-[85%] rounded-2xl px-4 py-2.5 text-sm', mine ? 'bg-brand-soft' : 'bg-surface-2')}>
                  {!mine && <p className="text-xs font-semibold text-muted">{r.authorName || 'İstifadəçi'}</p>}
                  <p className="whitespace-pre-wrap break-words">{r.body}</p>
                  <p className="mt-1 flex flex-wrap items-center justify-end gap-2 text-xs text-muted">
                    <time dateTime={r.createdAt}>{formatDateTime(r.createdAt)}</time>
                    {mine && <ReplyStatus readAt={r.readAt} />}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div ref={endRef} />
      {canReply ? (
        <div className="grid gap-2">
          <TextArea label="Cavabınız" rows={3} value={text} maxLength={REPLY_MAX} disabled={busy} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); void submit(); } }}
            hint={`${text.length} / ${REPLY_MAX} · Ctrl+Enter ilə göndər`} />
          <div className="flex justify-end"><Button onClick={submit} loading={busy} disabled={!text.trim()}>Cavab göndər</Button></div>
        </div>
      ) : (
        <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">Bu mesajı hesabsız istifadəçi göndərib, ona cavab vermək mümkün deyil.</p>
      )}
    </section>
  );
}
