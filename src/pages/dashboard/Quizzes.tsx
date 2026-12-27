import { useAuth } from '@/context/AuthContext';
import { useSeo } from '@/hooks/useSeo';
import { Practice } from '@/pages/public/Quiz';
import { listBanks } from '@/services/quiz';

export default function Quizzes() {
  useSeo('İmtahana hazırlıq');
  const { user } = useAuth();
  return <Practice load={listBanks} userId={user?.uid} />;
}
