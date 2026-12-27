import { useCallback, useEffect } from 'react';
import { saveForOffline, withCache } from '@/lib/offline';
import { useAuth } from '@/context/AuthContext';
import { useSeo } from '@/hooks/useSeo';
import { Practice } from '@/pages/public/Quiz';
import { listBanks } from '@/services/quiz';

export default function Quizzes() {
  useSeo('İmtahana hazırlıq');
  const { user } = useAuth();
  const load = useCallback(() => withCache(`banks:${user?.uid}`, listBanks), [user?.uid]);
  useEffect(() => { void saveForOffline().catch(() => {}); }, []);
  return <Practice load={load} userId={user?.uid} />;
}
