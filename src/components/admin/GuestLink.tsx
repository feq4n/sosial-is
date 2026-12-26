import { Button, Card } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { useAsync } from '@/hooks/useAsync';
import { getGuestToken, renewGuestToken, type Section } from '@/services/guest';
import { friendlyError } from '@/utils/errors';

export function GuestLink({ section }: { section: Section }) {
  const token = useAsync(() => getGuestToken(section), [section]);
  const toast = useToast();
  const link = token.data ? `${window.location.origin}/${section === 'tests' ? 't' : 'i'}/${token.data}` : '';
  return (
    <Card className="mb-4 grid gap-2 p-4">
      <p className="font-bold">Girişsiz tələbələr üçün link</p>
      <p className="break-all text-sm text-muted">{link || token.error || 'Yüklənir…'}</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={!link} onClick={() => navigator.clipboard.writeText(link).then(() => toast.success('Link kopyalandı'), () => toast.error('Kopyalanmadı, linki əl ilə seçin.'))}>Linki kopyala</Button>
        <Button variant="secondary" disabled={!link} onClick={() => {
          if (window.confirm('Köhnə link işləməyəcək. Yeni link yaradılsın?')) renewGuestToken(section).then(token.reload, (e) => toast.error(friendlyError(e)));
        }}>Yeni link</Button>
      </div>
    </Card>
  );
}
