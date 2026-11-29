import { useSeo } from '@/hooks/useSeo';
import { PageHeader } from '@/components/ui';
import { SpecialtyCards } from '@/components/SpecialtyCard';
import { useBranding, useText } from '@/services/siteConfig';
import { useSpecialties } from '@/services/specialties';

export default function About() {
  useSeo('İxtisaslar', 'Azərbaycan Dövlət Pedaqoji Kollecinin Sosial İş, KŞATS və KŞŞİ ixtisaslarının tam adı, kodu, müddəti, krediti və qəbul balları.');
  const specs = useSpecialties();
  const t = useText();
  const { orgName } = useBranding();
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <PageHeader title={t('page.about.title')} text={t('page.about.text', { org: orgName })} />
      <SpecialtyCards items={specs} />
    </div>
  );
}
