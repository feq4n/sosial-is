import { useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { StudentPicker } from '@/components/StudentPicker';
import { Button, EmptyState, ErrorState, ListSkeleton, PageHeader } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { OfflineStatus } from '@/components/OfflineStatus';
import { isNetworkError, withCache } from '@/lib/offline';
import { todayIso } from '@/lib/schedule';
import { ExamCard } from '@/pages/dashboard/Exams';
import { guestExams, guestGroups, guestSearch } from '@/services/guest';

interface Me { group: string; name: string }
const COOKIE = 'exam_me';
function readMe(): Me | null {
  try {
    const raw = document.cookie.split('; ').find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    const me = raw ? (JSON.parse(decodeURIComponent(raw)) as Me) : null;
    return me?.group && me.name ? me : null;
  } catch { return null; }
}
function writeMe(me: Me | null) {
  document.cookie = `${COOKIE}=${me ? encodeURIComponent(JSON.stringify(me)) : ''}; path=/; max-age=${me ? 31536000 : 0}; SameSite=Lax`;
}

export default function GuestExams() {
  const { token = '' } = useParams();
  useSeo('İmtahan vaxtları', undefined, { noindex: true });
  const [me, setMe] = useState(readMe);
  const names = useRef(new Map<number, Me>());
  const groups = useAsync(() => withCache(`guest-groups:${token}`, () => guestGroups(token), isNetworkError), [token]);
  const items = useAsync(() => (me ? withCache(`guest-exams:${token}:${me.group}:${me.name}`, () => guestExams(token, me.group, me.name), isNetworkError) : Promise.resolve([])), [token, me]);
  const save = (next: Me | null) => { writeMe(next); setMe(next); };
  const failed = groups.error ?? items.error;
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <PageHeader title="İmtahan vaxtları" text={me ? `${me.name}, ${me.group}` : undefined} />
      <OfflineStatus />
      {groups.loading ? <ListSkeleton rows={3} /> : failed ? <ErrorState message="Link işləmir və ya bağlantı yoxdur. Sizə göndərilən linki yoxlayın." onRetry={() => { groups.reload(); items.reload(); }} />
        : !groups.data?.length ? <EmptyState title="İmtahan cədvəli hələ dərc olunmayıb" />
        : !me ? (
          <StudentPicker groups={groups.data} defaults={{}}
            search={async (group, query) => {
              const found = await guestSearch(token, group, query);
              found.forEach((s) => names.current.set(s.id, { group, name: s.name }));
              return found;
            }}
            link={async (id) => save(names.current.get(id) ?? null)} onDone={() => undefined} />
        ) : (
          <div className="grid gap-3">
            {items.loading ? <ListSkeleton rows={3} /> : items.data?.length
              ? items.data.map((x, i) => <ExamCard key={i} item={x} today={todayIso()} />)
              : <EmptyState title="İmtahan tapılmadı" />}
            <Button variant="secondary" onClick={() => save(null)}>Bu mən deyiləm</Button>
          </div>
        )}
    </div>
  );
}
