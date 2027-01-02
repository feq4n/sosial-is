import { useEffect, useState } from 'react';
import { BUILTIN_BANK_ID } from '@/lib/builtinBank';
import { applyServer, loadStats, saveStats } from '@/lib/quizStats';
import { syncProgress } from '@/services/quizProgress';

export function useOfflineSync(userId: string | undefined, banks: { id: string }[] | null | undefined, openId: string | undefined) {
  const [online, setOnline] = useState(0);
  useEffect(() => {
    const again = () => setOnline((n) => n + 1);
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, []);
  useEffect(() => {
    if (!userId || !banks || !navigator.onLine) return;
    for (const { id } of banks) {
      if (id === openId || id === BUILTIN_BANK_ID) continue;
      const key = `${userId}:${id}`;
      const sent = loadStats(key).pending;
      if (!sent?.length) continue;
      syncProgress(id, sent).then((rows) => saveStats(key, applyServer(loadStats(key), rows, sent)), () => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, banks, online]);
}
