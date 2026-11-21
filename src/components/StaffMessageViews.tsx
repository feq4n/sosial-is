import { Badge, Button, Modal } from '@/components/ui';
import { StaffThread } from '@/components/StaffThread';
import { formatDateTime } from '@/utils/format';
import type { StaffMessage } from '@/types';

export function StaffMessageStatusBadge({ status }: { status: StaffMessage['status'] }) {
  return status === 'read' ? <Badge tone="success">Oxundu</Badge> : <Badge>Göndərildi</Badge>;
}

/** Mesajın tam məzmunu (yalnız oxumaq üçün: redaktə, silmə və yönləndirmə yoxdur). */
export function StaffMessageDialog({ message, perspective, viewerId, onClose }: { message: StaffMessage | null; perspective: 'sender' | 'recipient'; viewerId?: string; onClose: () => void }) {
  return (
    <Modal open={!!message} onClose={onClose} title={message?.subject ?? 'Mesaj'} wide>
      {message && (
        <div className="grid gap-4">
          {perspective === 'recipient' ? (
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="font-semibold text-muted">Göndərən</dt><dd className="break-words"><span data-testid="staff-message-sender">{message.senderName}</span>{!message.senderVerified && <span className="ml-2" data-testid="staff-message-unverified"><Badge tone="danger">Təsdiqlənməmiş</Badge></span>}</dd></div>
              <div><dt className="font-semibold text-muted">Qrup</dt><dd className="break-words" data-testid="staff-message-group">{message.senderGroup || '—'}</dd></div>
              <div><dt className="font-semibold text-muted">Mövzu</dt><dd className="break-words">{message.subject}</dd></div>
              <div><dt className="font-semibold text-muted">Tarix</dt><dd>{formatDateTime(message.createdAt)}</dd></div>
              <div><dt className="font-semibold text-muted">Status</dt><dd className="mt-0.5"><StaffMessageStatusBadge status={message.status} /></dd></div>
              {message.readAt && <div><dt className="font-semibold text-muted">Oxunma vaxtı</dt><dd>{formatDateTime(message.readAt)}</dd></div>}
            </dl>
          ) : (
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="font-semibold text-muted">Kimə</dt><dd className="break-words">{message.recipientName}</dd></div>
              <div><dt className="font-semibold text-muted">Göndərilmə tarixi</dt><dd>{formatDateTime(message.createdAt)}</dd></div>
              <div><dt className="font-semibold text-muted">Status</dt><dd className="mt-0.5"><StaffMessageStatusBadge status={message.status} /></dd></div>
              {message.readAt && <div><dt className="font-semibold text-muted">Oxunma vaxtı</dt><dd>{formatDateTime(message.readAt)}</dd></div>}
            </dl>
          )}
          {perspective === 'recipient' && !message.senderVerified && <p className="rounded-xl border border-danger/40 bg-danger-soft p-3 text-sm" role="note">Bu mesajı hesabsız qonaq göndərib. Yazılan ad və qrup təsdiqlənməyib və səhv ola bilər.</p>}
          <p className="whitespace-pre-wrap break-words rounded-xl bg-surface-2 p-4" data-testid="staff-message-body">{message.message}</p>
          {viewerId && <StaffThread key={message.id} message={message} viewerId={viewerId} />}
          <div className="flex justify-end"><Button variant="secondary" onClick={onClose}>Bağla</Button></div>
        </div>
      )}
    </Modal>
  );
}
