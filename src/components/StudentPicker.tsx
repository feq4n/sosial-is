import { useEffect, useState } from 'react';
import { UserRound } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { Card, SelectField, TextField } from '@/components/ui';
import { MIN_SEARCH, type StudentChoice } from '@/services/colloquium';
import { friendlyError } from '@/utils/errors';

/**
 * «Özünüzü tapın»: qrupu seç, soyadı yaz, siyahıdan ata adı ilə tam adını seç.
 * Eyni qrupda eyni soyad və adlı iki tələbə olarsa, onları yalnız ata adı fərqləndirir; seçim bu səbəbdən tələbənin özünə verilir.
 */
export function StudentPicker({ groups, defaults, search, link, onDone }: {
  groups: string[]; defaults: { group?: string; query?: string };
  search: (group: string, query: string) => Promise<StudentChoice[]>; link: (id: number) => Promise<unknown>; onDone: () => void;
}) {
  const toast = useToast();
  const [group, setGroup] = useState(defaults.group ?? '');
  const [query, setQuery] = useState(defaults.query ?? '');
  const [results, setResults] = useState<StudentChoice[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const ready = !!group && query.trim().length >= MIN_SEARCH;

  useEffect(() => {
    if (!ready) { setResults(null); return; }
    let alive = true;
    setSearching(true);
    const t = setTimeout(() => {
      search(group, query)
        .then((r) => { if (alive) setResults(r); })
        .catch((e) => { if (alive) { setResults([]); toast.error(friendlyError(e)); } })
        .finally(() => { if (alive) setSearching(false); });
    }, 300);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, query, ready]);

  async function choose(s: StudentChoice) {
    setBusyId(s.id);
    try { await link(s.id); onDone(); }
    catch (e) { toast.error(friendlyError(e)); setBusyId(null); }
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold"><UserRound className="size-5 text-brand" aria-hidden />Özünüzü tapın</h2>
      <p className="mt-1 text-sm text-muted">Qrupunuzu seçin, soyadınızı yazın və siyahıdan <strong className="text-ink">öz tam adınızı (ata adı ilə)</strong> seçin. Eyni ad və soyadlı tələbələri ata adı fərqləndirir. Seçiminiz yadda qalır, bir dəfə etmək kifayətdir.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-[14rem_1fr]">
        <SelectField label="Qrup" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">Qrupu seçin</option>
          {groups.map((g) => <option key={g} value={g}>{g}</option>)}
        </SelectField>
        <TextField label="Soyad" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Məs.: Əliyeva" autoComplete="off"
          hint={`Ən azı ${MIN_SEARCH} hərf. Ə, İ, Ş… yerinə E, I, S yazsanız da tapılır.`} />
      </div>
      <div className="mt-4" aria-live="polite">
        {!ready ? <p className="text-sm text-muted">Qrupu seçib soyadı yazın.</p>
          : searching && !results ? <p className="text-sm text-muted">Axtarılır…</p>
          : results && results.length === 0 ? <p className="text-sm text-muted">Bu qrupda belə tələbə tapılmadı. Qrupu və soyadın yazılışını yoxlayın. Adınız yenə də görünmürsə, şöbəyə müraciət edin.</p>
          : (
            <ul className="grid gap-2">
              {results?.map((s) => (
                <li key={s.id}>
                  <button type="button" disabled={busyId !== null} onClick={() => void choose(s)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3 text-left font-semibold transition hover:border-brand hover:bg-brand-soft disabled:opacity-60">
                    <span className="break-words">{s.name}</span>
                    <span className="shrink-0 text-xs font-bold text-brand">{busyId === s.id ? 'Seçilir…' : 'Bu mənəm'}</span>
                  </button>
                </li>
              ))}
              {results && results.length >= 8 && <li className="text-xs text-muted">Nəticələr çoxdur: soyadı tam yazaraq daraldın.</li>}
            </ul>
          )}
      </div>
    </Card>
  );
}
