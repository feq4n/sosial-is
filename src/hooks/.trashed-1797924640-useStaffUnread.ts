import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRealtime } from '@/hooks/useRealtime';
import { isConfigured } from '@/lib/supabase';
import { STAFF_MESSAGES_CHANGED } from '@/lib/staffMessages';
import { countUnreadReplies, countUnreadStaffMessages } from '@/services/staffMessages';

/**
 * Oxunmamış say (yan menyu nişanı üçün), canlı yenilənir.
 *  - əməkdaş (admin/editor): oxunmamış gələn mesajlar + tələbələrin oxunmamış cavabları
 *  - tələbə (mode='student'): əməkdaşların oxunmamış cavabları
 */
export function useStaffUnread(mode: 'staff' | 'student' = 'staff'): number {
  const { user, role } = useAuth();
  const [count, setCount] = useState(0);
  const uid = user?.uid;
  const enabled = isConfigured && !!uid && (mode === 'student' || role === 'admin' || role === 'editor');

  const load = useCallback(() => {
    if (!enabled || !uid) return;
    const job = mode === 'staff'
      ? Promise.all([countUnreadStaffMessages(uid), countUnreadReplies(true)]).then(([a, b]) => a + b)
      : countUnreadReplies(false);
    job.then(setCount).catch(() => {});
  }, [enabled, uid, mode]);

  useEffect(() => {
    if (!enabled) { setCount(0); return; }
    load();
    window.addEventListener(STAFF_MESSAGES_CHANGED, load);
    return () => window.removeEventListener(STAFF_MESSAGES_CHANGED, load);
  }, [enabled, load]);

  useRealtime({ table: 'staff_messages', filter: uid ? `recipient_id=eq.${uid}` : undefined, enabled: enabled && mode === 'staff' }, load, load);
  useRealtime({ table: 'staff_message_replies', enabled }, load, load);

  return count;
}
