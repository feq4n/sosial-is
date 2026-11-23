import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Info, Link2Off, RotateCcw, Search, Trash2, Upload, Users, XCircle } from 'lucide-react';
import { Badge, Button, Card, CheckField, ConfirmDialog, EmptyState, ErrorState, ListSkeleton, PageHeader, SelectField, TextField } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { useAsync } from '@/hooks/useAsync';
import { useSeo } from '@/hooks/useSeo';
import { timetable } from '@/data/timetable';
import { isConfigured } from '@/lib/supabase';
import { readXlsx, XlsxError } from '@/lib/xlsx';
import { dayLabel, importColloquium, type ColloquiumImportResult, type Issue, type IssueLevel } from '@/lib/colloquium';
import {
  activateColloquiumSession, deleteColloquiumSession, ENTRY_LIMIT, listColloquiumRoster, listColloquiumSessions, publishColloquium, ROSTER_LIMIT,
  searchColloquiumEntries, unlinkColloquiumStudent, type ColloquiumSession, type RosterStudent,
} from '@/services/colloquium';
import { friendlyError } from '@/utils/errors';
import { formatDateTime } from '@/utils/format';

const LEVELS: { level: IssueLevel; label: string; tone: 'danger' | 'accent' | 'neutral'; icon: typeof XCircle }[] = [
  { level: 'error', label: 'Xəta', tone: 'danger', icon: XCircle },
  { level: 'warning', label: 'Xəbərdarlıq', tone: 'accent', icon: AlertTriangle },
  { level: 'note', label: 'Qeyd', tone: 'neutral', icon: Info },
];
const SHOW_LIMIT = 50;
const STATUS_TEXT = { scheduled: '', teacher: 'Müəllim keçirir', pending: 'Tarix yoxdur' } as const;

function IssueList({ issues, level }: { issues: Issue[]; level: IssueLevel }) {
  const [all, setAll] = useState(false);
  const meta = LEVELS.find((l) => l.level === level)!;
  const items = issues.filter((i) => i.level === level);
  if (!items.length) return null;
  const shown = all ? items : items.slice(0, SHOW_LIMIT);
  const Icon = meta.icon;
  const body = (
    <ul className="mt-2 grid gap-2">
      {shown.map((i, idx) => (
        <li key={idx} className="flex items-start gap-2.5 rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm">
          <Icon className={`mt-0.5 size-4 shrink-0 ${level === 'error' ? 'text-danger' : level === 'warning' ? 'text-accent' : 'text-muted'}`} aria-hidden />
          <div className="min-w-0"><p className="break-words">{i.message}</p>{i.where && <p className="mt-0.5 break-words text-xs text-muted">{i.where}</p>}</div>
        </li>
      ))}
      {items.length > shown.length && <li><Button size="sm" variant="secondary" onClick={() => setAll(true)}>Hamısını göstər (+{items.length - shown.length})</Button></li>}
    </ul>
  );
  return level === 'note'
    ? <details className="mt-4"><summary className="cursor-pointer text-sm font-bold">Qeydlər ({items.length})</summary>{body}</details>
    : <section className="mt-4"><h3 className="flex items-center gap-2 text-sm font-bold"><Badge tone={meta.tone}>{meta.label}</Badge>{items.length}</h3>{body}</section>;
}

/** Aktiv sessiyada axtarış: tələbə adı, qrup, tarix. */
function EntrySearch({ session }: { session: ColloquiumSession }) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [date, setDate] = useState('');
  const [applied, setApplied] = useState({ query: '', group: '', date: '' });
  const res = useAsync(() => searchColloquiumEntries({ sessionId: session.id, ...applied }), [session.id, applied.query, applied.group, applied.date]);
  const submit = (e: React.FormEvent) => { e.preventDefault(); setApplied({ query: query.trim(), group, date }); };

  return (
    <Card className="p-5">
      <h2 className="text-lg font-bold">Aktiv cədvəldə axtarış</h2>
      <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-[1fr_12rem_11rem_auto] sm:items-end">
        <TextField label="Tələbə" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Soyad və ya ad" />
        <SelectField label="Qrup" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">Hamısı</option>
          {session.groups.map((g) => <option key={g} value={g}>{g}</option>)}
        </SelectField>
        <TextField label="Tarix" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Button type="submit"><Search className="size-4" aria-hidden />Axtar</Button>
      </form>
      <div className="mt-4">
        {res.loading ? <ListSkeleton rows={2} /> : res.error ? <ErrorState message={res.error} onRetry={res.reload} /> : !res.data?.rows.length ? (
          <EmptyState title="Heç nə tapılmadı" />
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[40rem] text-left text-sm">
                <thead className="bg-surface-2 text-xs uppercase text-muted"><tr><th className="px-3 py-2">Tələbə</th><th className="px-3 py-2">Qrup</th><th className="px-3 py-2">Fənn</th><th className="px-3 py-2">Tarix</th><th className="px-3 py-2">Saat</th><th className="px-3 py-2">Qeyd</th></tr></thead>
                <tbody>
                  {res.data.rows.map((r) => (
                    <tr key={r.id} className="border-t border-line">
                      <td className="px-3 py-2 font-semibold">{r.studentName}</td>
                      <td className="px-3 py-2">{r.groupCode}</td>
                      <td className="px-3 py-2">{r.subject}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{r.examDate ? dayLabel(r.examDate) : <span className="text-muted">{STATUS_TEXT[r.status]}</span>}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{r.startTime && r.endTime ? `${r.startTime}–${r.endTime}` : '—'}</td>
                      <td className="px-3 py-2">{r.format ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {res.data.truncated && <p className="mt-2 text-xs text-muted">İlk {ENTRY_LIMIT} sətir göstərilir. Axtarışı daraldın (ad, qrup və ya tarix).</p>}
          </>
        )}
      </div>
    </Card>
  );
}

/**
 * Tələbə siyahısı: faylda olan hər tələbə (ad + ata adı + qrup) bir dəfə yazılıb.
 * Eyni qrupda eyni soyad+ad olan tələbələr «eyni ad» nişanı ilə göstərilir (onları yalnız ata adı fərqləndirir).
 * «Hesab» sütunu həmin tələbə ilə əlaqələnmiş sayt hesablarının sayıdır; səhv seçim sıfırlana bilər.
 */
function RosterCard({ session }: { session: ColloquiumSession }) {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [only, setOnly] = useState<'' | 'same' | 'unlinked'>('');
  const [applied, setApplied] = useState({ query: '', group: '', only: '' as '' | 'same' | 'unlinked' });
  const [unlink, setUnlink] = useState<RosterStudent | null>(null);
  const [busy, setBusy] = useState(false);
  const res = useAsync(() => listColloquiumRoster({ sessionId: session.id, ...applied }), [session.id, applied.query, applied.group, applied.only]);
  const submit = (e: React.FormEvent) => { e.preventDefault(); setApplied({ query: query.trim(), group, only }); };

  async function doUnlink() {
    if (!unlink) return;
    setBusy(true);
    try {
      const n = await unlinkColloquiumStudent(unlink.groupKey, unlink.studentKey);
      toast.success(n ? `${n} hesabın əlaqəsi sıfırlandı. Sahibi özünü yenidən seçəcək.` : 'Bu tələbəyə bağlı hesab tapılmadı.');
      res.refresh();
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); setUnlink(null); }
  }

  const stats = res.data?.stats;
  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold"><Users className="size-5 text-brand" aria-hidden />Tələbə siyahısı</h2>
      <p className="mt-1 text-sm text-muted">Cədvəldəki hər tələbə öz ata adı ilə ayrıca saxlanılır. Tələbə kabinetdə ya avtomatik (profil adı və qrupu qrupda təkdirsə), ya da özü seçərək tapılır.</p>
      {stats && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge tone="brand">{stats.total} tələbə</Badge>
          <Badge tone="success">{stats.linked} tələbənin hesabı bağlıdır</Badge>
          <Badge tone={stats.sameName ? 'accent' : 'neutral'}>{stats.sameName} eyni ad-soyadlı</Badge>
        </div>
      )}
      <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-[1fr_12rem_12rem_auto] sm:items-end">
        <TextField label="Tələbə" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Soyad və ya ad" />
        <SelectField label="Qrup" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">Hamısı</option>
          {session.groups.map((g) => <option key={g} value={g}>{g}</option>)}
        </SelectField>
        <SelectField label="Süzgəc" value={only} onChange={(e) => setOnly(e.target.value as '' | 'same' | 'unlinked')}>
          <option value="">Hamısı</option>
          <option value="same">Eyni ad-soyadlılar</option>
          <option value="unlinked">Hesabı bağlanmayanlar</option>
        </SelectField>
        <Button type="submit"><Search className="size-4" aria-hidden />Göstər</Button>
      </form>
      <div className="mt-4">
        {res.loading ? <ListSkeleton rows={2} /> : res.error ? <ErrorState message={res.error} onRetry={res.reload} /> : !res.data?.rows.length ? (
          <EmptyState title="Heç nə tapılmadı" />
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[40rem] text-left text-sm">
                <thead className="bg-surface-2 text-xs uppercase text-muted"><tr><th className="px-3 py-2">Tələbə (ata adı ilə)</th><th className="px-3 py-2">Qrup</th><th className="px-3 py-2">Növbə</th><th className="px-3 py-2">Fənn</th><th className="px-3 py-2">Hesab</th><th className="px-3 py-2"><span className="sr-only">Əməliyyat</span></th></tr></thead>
                <tbody>
                  {res.data.rows.map((r) => (
                    <tr key={r.id} className="border-t border-line">
                      <td className="px-3 py-2 font-semibold">{r.name}{r.sameName > 1 && <Badge tone="accent" className="ml-2">eyni ad ×{r.sameName}</Badge>}</td>
                      <td className="px-3 py-2">{r.group}</td>
                      <td className="px-3 py-2">{r.shift ?? '—'}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{r.entries} · tarixli {r.scheduled}</td>
                      <td className="px-3 py-2">{r.accounts > 0 ? <Badge tone="success">{r.accounts > 1 ? `${r.accounts} hesab` : 'bağlıdır'}</Badge> : <span className="text-muted">—</span>}</td>
                      <td className="px-3 py-2 text-right">{r.accounts > 0 && <Button size="sm" variant="secondary" onClick={() => setUnlink(r)} aria-label={`${r.name} əlaqəsini sıfırla`}><Link2Off className="size-4" aria-hidden /></Button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {res.data.truncated && <p className="mt-2 text-xs text-muted">İlk {ROSTER_LIMIT} tələbə göstərilir. Qrup və ya ad üzrə daraldın.</p>}
          </>
        )}
      </div>
      <ConfirmDialog open={!!unlink} title="Əlaqə sıfırlansın?" confirmLabel="Sıfırla" loading={busy} onClose={() => setUnlink(null)} onConfirm={() => void doUnlink()}
        text={`«${unlink?.name ?? ''}» tələbəsinə bağlı hesab(lar) növbəti dəfə kollokvium səhifəsini açanda özünü yenidən seçməli olacaq. Səhv hesab bağlayıbsa istifadə edin.`} />
    </Card>
  );
}

/** /admin/colloquium — kollokvium cədvəli: Excel yüklə → sistem yoxlayır → dərc et. Dərs cədvəlindən ayrıdır. */
export function AdminColloquium() {
  useSeo('Kollokvium (admin)', undefined, { noindex: true });
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const sessions = useAsync(() => (isConfigured ? listColloquiumSessions() : Promise.resolve([] as ColloquiumSession[])), []);

  const [title, setTitle] = useState('I kollokvium');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ColloquiumImportResult | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [ack, setAck] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [restoreId, setRestoreId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c = { error: 0, warning: 0, note: 0 };
    for (const i of result?.issues ?? []) c[i.level] += 1;
    return c;
  }, [result]);
  const active = sessions.data?.find((s) => s.isActive);
  const blocked = !result || result.rows.length === 0 || counts.error > 0 || (counts.warning > 0 && !ack) || !title.trim() || !isConfigured;

  async function check(f: File) {
    setChecking(true); setFatal(null); setResult(null); setAck(false);
    try {
      const wb = await readXlsx(await f.arrayBuffer());
      setResult(importColloquium(wb, { knownGroups: timetable.groups.map((g) => g.code) }));
    } catch (e) {
      setFatal(e instanceof XlsxError ? e.message : 'Fayl oxuna bilmədi. Excel (.xlsx) faylı seçdiyinizə əmin olun.');
    } finally { setChecking(false); }
  }
  const onFile = (f: File | null) => { setFile(f); if (!f) { setResult(null); setFatal(null); return; } void check(f); };

  async function publish() {
    if (!result) return;
    setPublishing(true);
    try {
      await publishColloquium(title, (file?.name ?? '').slice(0, 200), note, result.rows);
      setConfirm(false); setResult(null); setFile(null); setNote(''); setAck(false);
      if (fileRef.current) fileRef.current.value = '';
      sessions.refresh();
      toast.success('Kollokvium cədvəli dərc edildi. Tələbələr öz vaxtlarını görür.');
    } catch (e) { toast.error(friendlyError(e)); setConfirm(false); } finally { setPublishing(false); }
  }
  async function restore() {
    if (!restoreId) return;
    setPublishing(true);
    try { await activateColloquiumSession(restoreId); sessions.refresh(); toast.success('Seçilən sessiya bərpa edildi.'); }
    catch (e) { toast.error(friendlyError(e)); } finally { setPublishing(false); setRestoreId(null); }
  }
  async function remove() {
    if (!deleteId) return;
    setPublishing(true);
    try { await deleteColloquiumSession(deleteId); sessions.refresh(); toast.success('Sessiya silindi.'); }
    catch (e) { toast.error(friendlyError(e)); } finally { setPublishing(false); setDeleteId(null); }
  }

  return (
    <>
      <PageHeader title="Kollokvium" text="Kollokvium cədvəlini Excel (.xlsx) ilə yükləyin. Cədvəldəki hər tələbə öz ata adı ilə ayrıca yazılır və yalnız öz fənn, tarix və saatını görür (eyni ad-soyadlı tələbələr də qarışmır). Bu bölmə dərs cədvəlindən ayrıdır və onu dəyişmir." />
      {!isConfigured && <p role="note" className="mb-4 rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-sm">Supabase qoşulmayıb: fayl yoxlana bilər, amma dərc etmək mümkün deyil.</p>}

      <div className="grid gap-6">
        <Card className="p-5">
          <h2 className="text-lg font-bold">Aktiv cədvəl</h2>
          {sessions.loading ? <ListSkeleton rows={1} /> : active ? (
            <p className="mt-1 text-sm text-muted">
              <strong className="text-ink">{active.title}</strong> · {active.entryCount} sətir · {active.studentCount} tələbə · {active.groupCount} qrup
              {active.firstDate && active.lastDate ? ` · ${dayLabel(active.firstDate)} – ${dayLabel(active.lastDate)}` : ''} · dərc: {formatDateTime(active.createdAt)}
            </p>
          ) : <p className="mt-1 text-sm text-muted">Hələ dərc olunmuş kollokvium cədvəli yoxdur. Tələbələr «Kollokvium» səhifəsində «hələ dərc olunmayıb» görür.</p>}
        </Card>

        <Card className="p-5">
          <h2 className="text-lg font-bold">Yeni cədvəl yüklə</h2>
          <p className="mt-1 text-sm text-muted">Sütunlar: Tələbənin soyadı, adı, atasının adı · Fənnin adı · Qrup · Tarix · Saat · Qeyd. Bir neçə vərəq (məs. I və II növbə) birlikdə oxunur. Yeni cədvəl dərc olunanda əvvəlkini əvəz edir (köhnəsi tarixçədə qalır).</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <TextField label="Ad" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} hint="Məs.: I kollokvium (payız 2026)" />
            <TextField label="Tələbələrə qeyd (könüllü)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} hint="Cədvəlin yuxarısında göstərilir." />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <input ref={fileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" id="ck-file" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
            <Button onClick={() => fileRef.current?.click()} loading={checking}><Upload className="size-4" aria-hidden />Excel faylı seç</Button>
            {file && <span className="inline-flex items-center gap-1.5 text-sm"><FileSpreadsheet className="size-4 text-brand" aria-hidden />{file.name}</span>}
          </div>
          <p className="mt-2 text-xs text-muted">Fayl yalnız brauzerdə oxunur; “Dərc et” düyməsinə basanadək heç nə saxlanmır.</p>

          {fatal && <div role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">{fatal}</div>}

          {result && (
            <div className="mt-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={counts.error ? 'danger' : 'success'}>{counts.error ? `${counts.error} xəta` : 'Xəta yoxdur'}</Badge>
                <Badge tone={counts.warning ? 'accent' : 'neutral'}>{counts.warning} xəbərdarlıq</Badge>
                <Badge>{counts.note} qeyd</Badge>
                {result.rows.length > 0 && <Badge tone="brand">{result.stats.rows} sətir · {result.stats.students} tələbə · {result.stats.groups} qrup</Badge>}
              </div>
              {result.rows.length > 0 && (
                <p className="mt-3 text-sm text-muted">
                  Vərəqlər: {result.stats.sheets.join(', ')} · tarixli: {result.stats.scheduled} · müəllim keçirir: {result.stats.teacher} · tarix təyin olunmayıb: {result.stats.pending}{result.stats.sameName ? ` · eyni ad-soyadlı qrup: ${result.stats.sameName}` : ''}
                  {result.stats.firstDate && result.stats.lastDate ? ` · ${dayLabel(result.stats.firstDate)} – ${dayLabel(result.stats.lastDate)}` : ''}
                </p>
              )}
              {counts.error > 0 && <p className="mt-3 text-sm font-semibold text-danger">Xətalar düzəldilənədək cədvəl dərc edilə bilməz.</p>}
              {counts.error === 0 && counts.warning === 0 && result.rows.length > 0 && <p className="mt-3 text-sm font-semibold text-success">Problem tapılmadı. Dərc edə bilərsiniz.</p>}
              {LEVELS.map((l) => <IssueList key={l.level} issues={result.issues} level={l.level} />)}

              {result.perGroup.length > 0 && (
                <details className="mt-5">
                  <summary className="cursor-pointer text-sm font-bold">Qrup üzrə icmal ({result.perGroup.length})</summary>
                  <div className="mt-2 overflow-x-auto rounded-xl border border-line">
                    <table className="w-full min-w-[32rem] text-left text-sm">
                      <thead className="bg-surface-2 text-xs uppercase text-muted"><tr><th className="px-3 py-2">Qrup</th><th className="px-3 py-2">Tələbə</th><th className="px-3 py-2">Fənn</th><th className="px-3 py-2">Tarixlər</th></tr></thead>
                      <tbody>
                        {result.perGroup.map((g) => (
                          <tr key={g.group} className="border-t border-line"><td className="px-3 py-2 font-semibold">{g.group}</td><td className="px-3 py-2">{g.students}</td><td className="px-3 py-2">{g.subjects}</td>
                            <td className="px-3 py-2">{g.dates.length ? g.dates.map((d) => `${d.slice(8, 10)}.${d.slice(5, 7)}`).join(', ') : '—'}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}

              <div className="mt-6 grid gap-3 border-t border-line pt-5">
                {counts.warning > 0 && <CheckField label={`${counts.warning} xəbərdarlığa baxdım, davam etmək istəyirəm`} checked={ack} onChange={(e) => setAck(e.target.checked)} />}
                <div><Button onClick={() => setConfirm(true)} disabled={blocked}>Cədvəli dərc et</Button></div>
              </div>
            </div>
          )}
        </Card>

        {active && <RosterCard session={active} />}

        {active && <EntrySearch session={active} />}

        <Card className="p-5">
          <h2 className="text-lg font-bold">Əvvəlki sessiyalar</h2>
          {sessions.loading ? <ListSkeleton rows={2} /> : sessions.error ? <ErrorState message={sessions.error} onRetry={sessions.reload} /> : !sessions.data?.length ? (
            <EmptyState title="Hələ sessiya yoxdur" />
          ) : (
            <ul className="mt-3 grid gap-2">
              {sessions.data.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-2 px-3.5 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{s.title} {s.isActive && <Badge tone="success" className="ml-1"><CheckCircle2 className="size-3" aria-hidden />Aktiv</Badge>}</p>
                    <p className="text-xs text-muted">{formatDateTime(s.createdAt)} · {s.entryCount} sətir · {s.studentCount} tələbə · {s.groupCount} qrup{s.sourceName ? ` · ${s.sourceName}` : ''}{s.note ? ` · ${s.note}` : ''}</p>
                  </div>
                  {!s.isActive && <Button size="sm" variant="secondary" onClick={() => setRestoreId(s.id)}><RotateCcw className="size-4" aria-hidden />Bərpa et</Button>}
                  {!s.isActive && <Button size="sm" variant="secondary" onClick={() => setDeleteId(s.id)} aria-label={`${s.title} sessiyasını sil`}><Trash2 className="size-4" aria-hidden /></Button>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <ConfirmDialog open={confirm} title="Kollokvium cədvəli dərc edilsin?" confirmLabel="Dərc et" loading={publishing} onClose={() => setConfirm(false)} onConfirm={() => void publish()}
        text={`Tələbələr dərhal yeni cədvəli (${result?.stats.rows ?? 0} sətir, ${result?.stats.students ?? 0} tələbə, ${result?.stats.groups ?? 0} qrup) görəcək.${active ? ` Hazırkı aktiv cədvəl («${active.title}») əvəz olunur, amma tarixçədə qalır.` : ''}`} />
      <ConfirmDialog open={!!restoreId} title="Sessiya bərpa edilsin?" confirmLabel="Bərpa et" loading={publishing} onClose={() => setRestoreId(null)} onConfirm={() => void restore()}
        text="Seçilən köhnə sessiya aktiv olacaq və tələbələr dərhal onu görəcək." />
      <ConfirmDialog open={!!deleteId} title="Sessiya silinsin?" confirmLabel="Sil" loading={publishing} onClose={() => setDeleteId(null)} onConfirm={() => void remove()}
        text="Bu sessiyanın bütün sətirləri həmişəlik silinəcək." />
    </>
  );
}
