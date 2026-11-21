import { postGuestMessage } from '@/lib/guestApi';
import { supabase } from '@/lib/supabase';
import { STAFF_MESSAGES_CHANGED, normalizeSpaces, validateStaffMessageFields } from '@/lib/staffMessages';
import type { StaffMessage, StaffReply } from '@/types';
import { fromRow, need, unwrap } from './db';

const COLS = 'id, sender_id, recipient_id, subject, message, status, created_at, read_at, sender_name, sender_group, sender_verified, recipient_name';
const map = (row: Record<string, unknown>) => fromRow<StaffMessage>(row, ['createdAt', 'readAt']);

export interface StaffMessageDraft { recipientId: string; senderName: string; senderGroup: string; subject: string; message: string; website?: string; captchaToken?: string }

export async function sendStaffMessage(d: StaffMessageDraft): Promise<void> {
  need();
  const draft: StaffMessageDraft = {
    recipientId: d.recipientId,
    senderName: normalizeSpaces(d.senderName),
    senderGroup: normalizeSpaces(d.senderGroup),
    subject: d.subject.trim(),
    message: d.message.trim(),
  };
  if (Object.keys(validateStaffMessageFields(draft)).length) throw Object.assign(new Error('invalid-message'), { code: 'validation_failed' });
  const { data: auth } = await supabase.auth.getSession();
  if (auth.session) {
    unwrap(await supabase.rpc('send_staff_message', {
      p_recipient_id: draft.recipientId,
      p_subject: draft.subject,
      p_message: draft.message,
      p_sender_name: draft.senderName,
      p_sender_group: draft.senderGroup,
    }));
  } else {
    await postGuestMessage({
      kind: 'staff_message',
      recipientId: draft.recipientId,
      senderName: draft.senderName,
      senderGroup: draft.senderGroup,
      subject: draft.subject,
      message: draft.message,
      website: d.website ?? '',
      ...(d.captchaToken ? { captchaToken: d.captchaToken } : {}),
    });
  }
  notifyChanged();
}

/** Tələbənin göndərdiyi mesajlar (ən yenisi birinci). */
export async function listSentMessages(uid: string): Promise<StaffMessage[]> {
  need();
  const rows = unwrap(await supabase.from('staff_messages').select(COLS).eq('sender_id', uid).order('created_at', { ascending: false })) as Record<string, unknown>[];
  return rows.map(map);
}

/** Əməkdaşa göndərilən mesajlar (ən yenisi birinci). */
export async function listInboxMessages(uid: string): Promise<StaffMessage[]> {
  need();
  const rows = unwrap(await supabase.from('staff_messages').select(COLS).eq('recipient_id', uid).order('created_at', { ascending: false })) as Record<string, unknown>[];
  return rows.map(map);
}

/** Mesajı oxundu işarələyir (yalnız alıcı; read_at serverdə təyin olunur). Artıq oxunmuşdursa heç nə etmir və null qaytarır. */
export async function markStaffMessageRead(id: string): Promise<{ readAt?: string } | null> {
  need();
  const rows = unwrap(await supabase.from('staff_messages').update({ status: 'read' }).eq('id', id).eq('status', 'sent').select('id, read_at')) as Record<string, unknown>[];
  notifyChanged();
  const row = rows?.[0];
  return row ? { readAt: fromRow<{ readAt?: string }>(row, ['readAt']).readAt } : null;
}

export async function countUnreadStaffMessages(uid: string): Promise<number> {
  need();
  const res = await supabase.from('staff_messages').select('id', { count: 'exact', head: true }).eq('recipient_id', uid).eq('status', 'sent');
  if (res.error) throw res.error;
  return res.count ?? 0;
}

// ---------------------------------------------------------------------------
// Cavablar (mesaj zənciri): supabase/migrations/20261010000001_realtime_and_staff_replies.sql
// ---------------------------------------------------------------------------
export const REPLY_MAX = 3000;
const RCOLS = 'id, message_id, author_id, author_name, body, created_at, read_at';
const mapReply = (row: Record<string, unknown>) => fromRow<StaffReply>(row, ['createdAt', 'readAt']);
export const replyFromRow = mapReply;

export async function listReplies(messageId: string): Promise<StaffReply[]> {
  need();
  const rows = unwrap(await supabase.from('staff_message_replies').select(RCOLS).eq('message_id', messageId).order('created_at', { ascending: true })) as Record<string, unknown>[];
  return rows.map(mapReply);
}

/** Cavab göndərir (yalnız mesajın iştirakçıları; müəllif və vaxt serverdə təyin olunur). */
export async function sendReply(messageId: string, body: string): Promise<StaffReply> {
  need();
  const text = body.trim();
  if (!text || text.length > REPLY_MAX) throw Object.assign(new Error('invalid-reply'), { code: 'validation_failed' });
  const row = unwrap(await supabase.from('staff_message_replies').insert({ message_id: messageId, body: text }).select(RCOLS).single()) as Record<string, unknown>;
  notifyChanged();
  return mapReply(row);
}

/** Qarşı tərəfin cavablarını oxundu işarələyir (öz cavabları dəyişmir). */
export async function markRepliesRead(messageId: string): Promise<number> {
  need();
  const n = unwrap(await supabase.rpc('mark_staff_replies_read', { p_message_id: messageId })) as number | null;
  notifyChanged();
  return n ?? 0;
}

/** Oxunmamış cavab sayı. asRecipient=true: əməkdaş qutusu; false: tələbənin göndərdikləri. */
export async function countUnreadReplies(asRecipient: boolean): Promise<number> {
  need();
  const n = unwrap(await supabase.rpc('count_unread_staff_replies', { p_as_recipient: asRecipient })) as number | null;
  return n ?? 0;
}

function notifyChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(STAFF_MESSAGES_CHANGED));
}
