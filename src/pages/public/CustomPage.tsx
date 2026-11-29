import { useParams } from 'react-router-dom';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { Markdown } from '@/components/chat/Markdown';
import { ButtonLink, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui';
import { getCustomPageBySlug } from '@/services/customPages';

/** /p/:slug — admin panelində (Əlavə səhifələr) yaradılan səhifə. */
export default function CustomPage() {
  const { slug = '' } = useParams();
  const { data, loading, error, reload } = useAsync(() => getCustomPageBySlug(slug), [slug]);
  useSeo(data?.title ?? 'Səhifə', data?.summary || undefined);
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      {loading ? <Skeleton className="h-64" />
        : error ? <ErrorState message={error} onRetry={reload} />
        : data ? (
          <>
            <PageHeader title={data.title} text={data.summary || undefined} />
            <div className="rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-8"><Markdown text={data.body} className="text-base" /></div>
          </>
        )
        : <EmptyState title="Səhifə tapılmadı" text="Bu səhifə mövcud deyil və ya gizlədilib." action={<ButtonLink to="/">Ana səhifə</ButtonLink>} />}
    </div>
  );
}
