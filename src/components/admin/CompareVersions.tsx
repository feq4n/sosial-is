import { useState } from 'react';
import { SelectField } from '@/components/ui';
import { diffVersions, type ConfigVersion } from '@/services/siteConfig';
import { formatDateTime } from '@/utils/format';
import { LoadedDiff } from './DiffList';

/** İki vəziyyəti müqayisə: “əvvəl” → “sonra”. Hər versiya həmin saxlamadan ƏVVƏLKİ vəziyyəti göstərir; “current” = hazırkı saxlanılmış sayt. */
export function CompareVersions({ versions }: { versions: ConfigVersion[] }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('current');
  const opts = (
    <>
      <option value="current">Hazırkı vəziyyət</option>
      {versions.map((v) => <option key={v.id} value={v.id}>{formatDateTime(v.createdAt)} tarixindən əvvəl ({v.author})</option>)}
    </>
  );
  return (
    <section aria-label="Versiyaları müqayisə et" className="mb-6 grid gap-3 rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-lg font-bold">Versiyaları müqayisə et</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField label="Əvvəl" value={from} onChange={(e) => setFrom(e.target.value)}><option value="">Seçin…</option>{opts}</SelectField>
        <SelectField label="Sonra" value={to} onChange={(e) => setTo(e.target.value)}>{opts}</SelectField>
      </div>
      {from && from === to && <p className="text-sm text-muted">Eyni vəziyyət seçilib.</p>}
      {from && from !== to && <LoadedDiff deps={[from, to]} load={() => diffVersions(from, to)} />}
      {!from && <p className="text-sm text-muted">Müqayisə üçün “Əvvəl” vəziyyətini seçin.</p>}
    </section>
  );
}
