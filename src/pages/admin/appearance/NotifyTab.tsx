import { RotateCcw } from 'lucide-react';
import { Button, TextField } from '@/components/ui';
import { fillTemplate, TEMPLATE_GROUPS, TEMPLATE_MAX, TEMPLATES, unknownPlaceholders } from '@/lib/siteConfig';
import { Panel, type TabProps } from './shared';

const SAMPLE: Record<string, string> = {
  sender: 'Aysel Məmmədova', subject: 'Kollokvium tarixi haqqında sual', title: 'Təcrübə üzrə sorğu', text: 'Salam, cavabınız üçün təşəkkür edirəm.',
};

export function NotifyTab({ draft, update }: TabProps) {
  const set = (key: string, v: string) => update((d) => {
    const templates = { ...d.templates };
    if (v) templates[key] = v; else delete templates[key];
    return { ...d, templates };
  });
  return (
    <div className="grid gap-6">
      <p className="rounded-xl border border-line bg-surface-2/60 p-4 text-sm text-muted">
        Bu mətnlər həm push bildirişdə, həm də e-poçt bildirişinin başlığında və mətnində göstərilir. Yeri gələn məlumat <code className="rounded bg-surface px-1">{'{ad}'}</code> yer tutucusu ilə yazılır.
        Boş sahə standart mətni saxlayır. Dəyişiklik yalnız <strong>yeni</strong> bildirişlərə təsir edir. Başlıq 160, mətn 500 simvola kəsilir.
        Server tərəfi üçün <code className="rounded bg-surface px-1">20261129000002_site_customization_v2.sql</code> miqrasiyası bazada tətbiq olunmalıdır.
      </p>
      <div className="grid gap-6 lg:grid-cols-2">
        {TEMPLATE_GROUPS.map((g) => {
          const defs = TEMPLATES.filter((t) => t.group === g);
          return (
            <Panel key={g} title={g}>
              {defs.map((t) => {
                const v = draft.templates[t.key] ?? '';
                const bad = unknownPlaceholders(v, t.vars);
                return (
                  <div key={t.key} className="grid gap-1.5">
                    <TextField label={t.label} maxLength={TEMPLATE_MAX} value={v} placeholder={t.default} onChange={(e) => set(t.key, e.target.value)}
                      hint={`Yer tutucular: ${t.vars.map((x) => `{${x}}`).join(' ')}`} error={bad.length ? `Naməlum yer tutucu: {${bad[0]}}` : undefined} />
                    <p className="text-xs text-muted">Nümunə: <span className="font-semibold text-ink">{fillTemplate(v || t.default, SAMPLE)}</span></p>
                    {v && <div><Button variant="ghost" size="sm" onClick={() => set(t.key, '')}><RotateCcw className="size-4" aria-hidden />Standart</Button></div>}
                  </div>
                );
              })}
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
