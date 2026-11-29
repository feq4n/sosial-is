import { Plus, Trash2 } from 'lucide-react';
import { Button, CheckField } from '@/components/ui';
import { DOMAIN_RE, type AuthConfig } from '@/lib/siteConfig';
import { ALLOWED_EMAIL_DOMAINS } from '@/config/site';
import { Panel, selectCls, type TabProps } from './shared';

export function AuthTab({ draft, update }: TabProps) {
  const a = draft.auth;
  const set = (p: Partial<AuthConfig>) => update((d) => ({ ...d, auth: { ...d.auth, ...p } }));
  const norm = (x: string) => x.trim().toLowerCase().replace(/^@/, '');
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title="İcazəli e-poçt domenləri" text="Doldurulubsa yalnız bu domenlərdən olan e-poçtla qeydiyyat mümkündür (məs. adpk.edu.az). Siyahı boşdursa serverin VITE_ALLOWED_EMAIL_DOMAINS dəyəri qüvvədədir.">
        <ul className="grid gap-2">
          {a.allowedDomains.map((d, i) => {
            const invalid = Boolean(d.trim()) && !DOMAIN_RE.test(norm(d));
            return (
              <li key={i} className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <input aria-label={`Domen ${i + 1}`} value={d} maxLength={100} placeholder="adpk.edu.az" onChange={(e) => set({ allowedDomains: a.allowedDomains.map((x, j) => (j === i ? e.target.value : x)) })} className={`${selectCls} ${invalid ? 'border-danger' : ''}`} />
                  {invalid && <p role="alert" className="mt-1 text-xs font-semibold text-danger">Düzgün domen yazın (məs. adpk.edu.az)</p>}
                </div>
                <button type="button" aria-label={`Domen ${i + 1}: sil`} onClick={() => set({ allowedDomains: a.allowedDomains.filter((_, j) => j !== i) })} className="grid size-11 place-items-center rounded-lg border border-line text-muted transition hover:text-danger"><Trash2 className="size-4" aria-hidden /></button>
              </li>
            );
          })}
        </ul>
        <div><Button variant="secondary" disabled={a.allowedDomains.length >= 20} onClick={() => set({ allowedDomains: [...a.allowedDomains, ''] })}><Plus className="size-4" aria-hidden />Domen əlavə et</Button></div>
        <p className="text-xs text-muted">
          {a.allowedDomains.length ? 'Yalnız yuxarıdakı domenlər qəbul edilir.' : ALLOWED_EMAIL_DOMAINS.length ? `Hazırda serverin siyahısı qüvvədədir: ${ALLOWED_EMAIL_DOMAINS.join(', ')}.` : 'Hazırda məhdudiyyət yoxdur: istənilən e-poçt qəbul edilir.'}
          {' '}Bu yoxlama qeydiyyat formunda aparılır; ciddi məhdudiyyət üçün Supabase Auth tərəfində də qayda qurun.
        </p>
      </Panel>
      <Panel title="Qeydiyyatda məcburi sahələr" text="Ad, soyad, e-poçt və şifrə həmişə məcburidir. Aşağıdakılar seçimlidir.">
        <CheckField label="İxtisas seçilməsi məcburi olsun" checked={a.requireSpecialty || a.requireGroup} disabled={a.requireGroup} onChange={(e) => set({ requireSpecialty: e.target.checked })} />
        <CheckField label="Qrup seçilməsi məcburi olsun" checked={a.requireGroup} onChange={(e) => set({ requireGroup: e.target.checked, ...(e.target.checked ? { requireSpecialty: true } : {}) })} />
        <p className="text-xs text-muted">Qrup məcburidirsə ixtisas da məcburidir (qrup ixtisasa görə seçilir). Tələbə siyahısı (Excel) üzrə avtomatik yoxlama aktivdirsə, qrup həmişə lazımdır: onu məcburi saxlayın, əks halda qeydiyyat siyahı yoxlamasından keçməyəcək. Qrupsuz tələbələrin “Bu gün” cədvəli boş görünəcək.</p>
      </Panel>
    </div>
  );
}
