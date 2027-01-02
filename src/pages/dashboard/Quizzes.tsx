import { useMemo } from 'react';
import { withMath } from '@/data/mathBank';
import { withCache } from '@/lib/offline';
import { useAuth } from '@/context/AuthContext';
import { useSeo } from '@/hooks/useSeo';
import { Practice } from '@/pages/public/Quiz';
import { listBanks } from '@/services/quiz';

export default function Quizzes() {
  useSeo('İmtahana hazırlıq');
  const { user } = useAuth();
  const load = useMemo(() => withMath(() => withCache(`banks:${user?.uid}`, listBanks)), [user?.uid]);
  return <Practice load={load} userId={user?.uid} />;
}
