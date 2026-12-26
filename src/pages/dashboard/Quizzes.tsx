import { useSeo } from '@/hooks/useSeo';
import { Practice } from '@/pages/public/Quiz';
import { listBanks } from '@/services/quiz';

export default function Quizzes() {
  useSeo('İmtahana hazırlıq');
  return <Practice load={listBanks} />;
}
