import { Check } from 'lucide-react';
import { CrudPage, type FieldDef } from '@/components/admin/CrudPage';
import { Badge } from '@/components/ui';
import { useSeo } from '@/hooks/useSeo';
import { customPagesApi, RESERVED_SLUGS } from '@/services/customPages';
import type { CustomPage } from '@/types';

const fields: FieldDef[] = [
  { name: 'title', label: 'Başlıq', type: 'text', required: true, min: 2, max: 120 },
  { name: 'slug', label: 'Ünvan (slug)', type: 'text', required: true, min: 2, max: 60, hint: 'Yalnız kiçik latın hərfləri, rəqəm və tire: məsələn qebul-qaydalari. Səhifə /p/qebul-qaydalari ünvanında açılır.' },
  { name: 'summary', label: 'Qısa təsvir (başlığın altında)', type: 'text', max: 300, blank: true },
  { name: 'body', label: 'Məzmun (Markdown)', type: 'textarea', max: 30000, blank: true, hint: '# Başlıq, **qalın**, *kursiv*, - siyahı, [mətn](https://...) və sadə cədvəl dəstəklənir. Xam HTML işləmir.' },
  { name: 'sortOrder', label: 'Sıra nömrəsi', type: 'text', numeric: true, default: 1000 },
  { name: 'active', label: 'Aktivdir (saytda açılsın)', type: 'checkbox', default: true },
];

export function AdminPages() {
  useSeo('Əlavə səhifələr (admin)', undefined, { noindex: true });
  return <CrudPage<CustomPage> title="Əlavə səhifələr" text="Kod yazmadan yeni səhifələr yaradın (qəbul qaydaları, əlaqə qrafiki və s.). Menyuya əlavə etmək üçün “Görünüş və tənzimləmələr → Menyu” bölməsində /p/ünvan keçidini yazın." singular="Səhifə"
    api={customPagesApi} fields={fields} includeDrafts sortKey="sortOrder" searchKeys={['title', 'slug']}
    validate={(v) => {
      const slug = String(v.slug ?? '');
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return 'Ünvan yalnız kiçik latın hərfləri, rəqəm və tiredən ibarət olmalıdır (məs. qebul-qaydalari)';
      if (RESERVED_SLUGS.includes(slug)) return 'Bu ünvan sistem tərəfindən istifadə olunur, başqa ad seçin';
      return Number.isInteger(v.sortOrder) ? null : 'Sıra nömrəsi tam ədəd olmalıdır';
    }}
    columns={[
      { header: 'Başlıq', cell: (r) => <span className="font-semibold">{r.title}</span> },
      { header: 'Ünvan', cell: (r) => <span className="break-all text-muted">/p/{r.slug}</span> },
      { header: 'Status', cell: (r) => (r.active ? <Badge tone="success"><Check className="size-3" aria-hidden />Aktiv</Badge> : <Badge>Gizli</Badge>) },
    ]} />;
}
