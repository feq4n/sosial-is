import { Badge, TextArea, TextField } from '@/components/ui';
import { SEO_DESC_MAX, SEO_PAGES, SEO_TITLE_MAX, type SeoPage, type SeoPageId } from '@/lib/siteConfig';
import { SITE_URL } from '@/config/site';
import { ImagePicker } from './BrandTab';
import { Panel, type TabProps } from './shared';

const EMPTY: SeoPage = { title: '', description: '', image: '' };

export function SeoTab({ draft, update }: TabProps) {
  const seo = draft.seo;
  const setPage = (id: SeoPageId, p: Partial<SeoPage>) => update((d) => {
    const next = { ...(d.seo.pages[id] ?? EMPTY), ...p };
    const pages = { ...d.seo.pages };
    if (!next.title && !next.description && !next.image) delete pages[id]; else pages[id] = next;
    return { ...d, seo: { ...d.seo, pages } };
  });
  return (
    <div className="grid gap-6">
      <Panel title="Paylaşım şəkli (og-image)" text="Link Telegram, WhatsApp, Facebook-da paylaşılanda görünən şəkil. Boş = quraşdırma faylındakı standart şəkil. Tövsiyə: 1200×630 px.">
        <ImagePicker label="Bütün səhifələr üçün" url={seo.ogImageUrl} fallback="/og-image.png" previewClass="h-16 w-32" onUrl={(u) => update((d) => ({ ...d, seo: { ...d.seo, ogImageUrl: u } }))} />
        <p className="text-xs text-muted">Diqqət: Telegram/WhatsApp kimi önizləmə botları səhifənin skriptini işlətmir, ona görə bəzən yalnız ilkin (standart) başlıq və şəkli göstərə bilər. Axtarış sistemləri (Google) isə burada yazılanı oxuyur.</p>
      </Panel>
      <Panel title="Səhifələrin başlığı və təsviri" text="Boş buraxılan sahə kodun öz mətnini saxlayır. Başlığa saytın adı avtomatik əlavə olunmur: yazdığınız kimi göstərilir.">
        <div className="grid gap-3">
          {SEO_PAGES.map((p) => {
            const v = seo.pages[p.id] ?? EMPTY;
            const filled = Boolean(v.title || v.description || v.image);
            return (
              <details key={p.id} className="rounded-xl border border-line bg-surface-2/40 p-4">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 text-sm font-semibold">
                  {p.label}<span className="font-normal text-muted">{p.path}</span>
                  {filled && <Badge tone="brand">Tənzimlənib</Badge>}
                </summary>
                <div className="mt-4 grid gap-3">
                  <TextField label="Başlıq" maxLength={SEO_TITLE_MAX} value={v.title} onChange={(e) => setPage(p.id, { title: e.target.value })} hint={`${v.title.length} / ${SEO_TITLE_MAX} (Google ~60 simvol göstərir)`} />
                  <TextArea label="Təsvir" rows={3} maxLength={SEO_DESC_MAX} value={v.description} onChange={(e) => setPage(p.id, { description: e.target.value })} hint={`${v.description.length} / ${SEO_DESC_MAX} (ideal: 120–160)`} />
                  <ImagePicker label="Bu səhifənin paylaşım şəkli (ixtiyari)" url={v.image} fallback="" resetLabel="Sil" previewClass="h-14 w-28" onUrl={(u) => setPage(p.id, { image: u })} />
                  {(v.title || v.description) && (
                    <div className="rounded-lg border border-line bg-surface p-3" aria-label="Axtarışda görünüş">
                      <p className="truncate text-xs text-muted">{SITE_URL}{p.path === '/' ? '' : p.path}</p>
                      <p className="truncate text-base font-semibold text-brand">{v.title || '(standart başlıq)'}</p>
                      <p className="line-clamp-2 text-sm text-muted">{v.description || '(standart təsvir)'}</p>
                    </div>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
